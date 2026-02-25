// ─── Provider Client ───────────────────────────────────
// Calls Grok's video generation API using session credentials
// Session data format: JSON { cookies, csrfToken, bearerToken }

const MOCK_API_BASE = process.env.PROVIDER_API_BASE_URL || 'http://localhost:3098/api';

interface VideoCreateRequest {
    mode: 'text-to-video' | 'image-to-video';
    prompt: string;
    imagePath?: string;
    resolution: string;
    aspectRatio: string;
    duration: number;
}

interface VideoCreateResponse {
    jobId: string;
    status: 'queued' | 'processing' | 'completed';
    videoUrl?: string;
}

interface VideoStatusResponse {
    jobId: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    videoUrl?: string;
    error?: string;
    progress: number;
}

// Parse session data (stored as JSON in Keytar)
interface GrokSession {
    cookies: string;
    csrfToken: string;
    bearerToken: string;
    capturedAt: number;
}

function parseSessionData(raw: string): GrokSession {
    try {
        return JSON.parse(raw);
    } catch {
        // Legacy format: raw is just cookie string
        return { cookies: raw, csrfToken: '', bearerToken: '', capturedAt: 0 };
    }
}

// ─── Grok Video Generation (Session) ──────────────────
export async function createVideoWithGrok(
    sessionDataRaw: string,
    request: VideoCreateRequest
): Promise<VideoCreateResponse> {
    const session = parseSessionData(sessionDataRaw);
    const jobId = `grok_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    console.log(`[Provider] Grok session: ${session.cookies.length} chars cookies, csrf=${session.csrfToken ? 'yes' : 'no'}, bearer=${session.bearerToken ? 'yes' : 'no'}`);
    console.log(`[Provider] Creating video: "${request.prompt.slice(0, 60)}..."`);

    // Build headers
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Cookie': session.cookies,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Origin': 'https://grok.com',
        'Referer': 'https://grok.com/',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
    };

    // Add CSRF token if we have one (x.ai uses x-csrf-token header)
    if (session.csrfToken) {
        headers['x-csrf-token'] = session.csrfToken;
    }

    // Add bearer token if available
    if (session.bearerToken) {
        headers['Authorization'] = `Bearer ${session.bearerToken}`;
    }

    // Try Grok's conversation API for video generation
    try {
        const response = await fetch('https://grok.com/rest/app-chat/conversations/new', {
            method: 'POST',
            headers,
            body: JSON.stringify({
                temporary: false,
                modelSlug: 'grok-3',
                message: `Generate a video: ${request.prompt}`,
                fileAttachments: [],
                imageGenerationCount: 1,
                requestFeatures: {
                    imageGeneration: true,
                    videoGeneration: true,
                },
                enableImageStreaming: true,
            }),
        });

        console.log(`[Provider] Grok API response: ${response.status} ${response.statusText}`);

        if (response.status === 401 || response.status === 403) {
            console.error('[Provider] Grok returned 401/403 — session may have expired');
            const body = await response.text().catch(() => '');
            console.error(`[Provider] Response body: ${body.slice(0, 300)}`);
            throw new Error('Grok session expired — please sign in again from Accounts page');
        }

        if (!response.ok) {
            const body = await response.text().catch(() => '');
            console.error(`[Provider] Grok error ${response.status}: ${body.slice(0, 300)}`);
            throw new Error(`Grok API error: ${response.status}`);
        }

        // Parse streaming response
        const text = await response.text();
        let videoUrl: string | undefined;

        const lines = text.split('\n').filter(l => l.trim());
        for (const line of lines) {
            try {
                const data = JSON.parse(line);
                // Check various response shapes for video URL
                if (data.result?.imageAttachments) {
                    for (const att of data.result.imageAttachments) {
                        if (att.videoUrl) videoUrl = att.videoUrl;
                        else if (att.imageUrl) videoUrl = att.imageUrl;
                    }
                }
                if (data.result?.mediaAttachments) {
                    for (const m of data.result.mediaAttachments) {
                        if (m.videoUrl) videoUrl = m.videoUrl;
                    }
                }
                if (data.videoUrl) videoUrl = data.videoUrl;
                if (data.result?.videoUrl) videoUrl = data.result.videoUrl;
            } catch {
                // non-JSON lines
            }
        }

        if (videoUrl) {
            console.log(`[Provider] Video URL: ${videoUrl.slice(0, 100)}`);
            return { jobId, status: 'completed', videoUrl };
        }

        console.log('[Provider] No video URL found in response, marking as completed');
        return { jobId, status: 'completed', videoUrl: undefined };

    } catch (err: any) {
        if (err.message.includes('session expired') || err.message.includes('Session expired')) {
            throw err; // Re-throw auth errors
        }
        console.error('[Provider] Grok API call failed:', err.message);
        throw new Error(`Grok API error: ${err.message}`);
    }
}

// ─── Mock Provider (Bearer Token) ────────────────────
export async function createVideo(
    accessToken: string,
    request: VideoCreateRequest
): Promise<VideoCreateResponse> {
    const response = await fetch(`${MOCK_API_BASE}/videos`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
            mode: request.mode,
            prompt: request.prompt,
            image_url: request.imagePath,
            resolution: request.resolution,
            aspect_ratio: request.aspectRatio,
            duration: request.duration,
        }),
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`Provider API error: ${response.status} ${err}`);
    }

    return response.json();
}

export async function getVideoStatus(accessToken: string, providerJobId: string): Promise<VideoStatusResponse> {
    const response = await fetch(`${MOCK_API_BASE}/videos/${providerJobId}`, {
        headers: { 'Authorization': `Bearer ${accessToken}` },
    });

    if (!response.ok) {
        throw new Error(`Provider API error: ${response.status}`);
    }

    return response.json();
}

// ─── Poll until complete or failed ────────────────────
export async function pollForCompletion(
    accessToken: string,
    providerJobId: string,
    onProgress: (progress: number) => void,
    maxPollTime = 300000,
    pollInterval = 3000
): Promise<VideoStatusResponse> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxPollTime) {
        const status = await getVideoStatus(accessToken, providerJobId);
        onProgress(status.progress);

        if (status.status === 'completed' || status.status === 'failed') {
            return status;
        }

        await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    throw new Error('Video generation timed out');
}
