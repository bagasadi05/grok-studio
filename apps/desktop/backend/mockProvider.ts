// ─── Mock Provider Server ──────────────────────────────
// Simulates a video generation provider with OAuth and video endpoints
// Run standalone: npm run mock:provider

import Fastify from 'fastify';
import crypto from 'crypto';

const fastify = Fastify({ logger: false });
const PORT = 3098;

// In-memory stores
const authCodes = new Map<string, { codeChallenge: string; redirectUri: string; userId: string }>();
const accessTokens = new Map<string, { userId: string; expiresAt: number }>();
const videoJobs = new Map<string, { status: string; progress: number; createdAt: number }>();

// ─── OAuth Endpoints ───────────────────────────────────

// GET /oauth/authorize — show consent page (like a real provider would)
fastify.get('/oauth/authorize', async (req, reply) => {
    const query = req.query as any;
    const { client_id, redirect_uri, response_type, state, code_challenge, code_challenge_method, scope } = query;

    if (response_type !== 'code') {
        return reply.status(400).send({ error: 'unsupported_response_type' });
    }

    // Generate auth code
    const code = crypto.randomBytes(16).toString('hex');
    const userId = `mock_user_${crypto.randomBytes(4).toString('hex')}`;

    authCodes.set(code, {
        codeChallenge: code_challenge,
        redirectUri: redirect_uri,
        userId,
    });

    // Build callback URLs
    const deepLinkUrl = `${redirect_uri}?code=${code}&state=${state}`;
    // Also provide localhost callback for dev mode (in case deep link doesn't work)
    const localhostUrl = `http://localhost:3098/oauth/callback-redirect?code=${code}&state=${state}&redirect_uri=${encodeURIComponent(redirect_uri)}`;

    // Show consent page (simulates real OAuth provider)
    reply.type('text/html').send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Grok Studio — Mock OAuth</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          background: #0a0a14;
          color: #e8e8f0;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100vh;
        }
        .card {
          background: #12121f;
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 16px;
          padding: 40px;
          max-width: 440px;
          width: 100%;
          text-align: center;
        }
        .logo {
          font-size: 28px;
          font-weight: 800;
          background: linear-gradient(135deg, #6c5ce7, #a29bfe);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          margin-bottom: 8px;
        }
        .subtitle { color: #6b6b8a; font-size: 14px; margin-bottom: 32px; }
        .info {
          background: rgba(108,92,231,0.08);
          border: 1px solid rgba(108,92,231,0.15);
          border-radius: 8px;
          padding: 16px;
          margin-bottom: 24px;
          text-align: left;
          font-size: 13px;
          line-height: 1.8;
        }
        .info strong { color: #a29bfe; }
        .btn {
          display: block;
          width: 100%;
          padding: 14px;
          border: none;
          border-radius: 10px;
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          margin-bottom: 12px;
          text-decoration: none;
          text-align: center;
          transition: all 0.2s;
        }
        .btn-primary {
          background: #6c5ce7;
          color: white;
        }
        .btn-primary:hover { background: #5f4ed4; box-shadow: 0 0 20px rgba(108,92,231,0.4); }
        .btn-secondary {
          background: rgba(255,255,255,0.05);
          color: #a29bfe;
          border: 1px solid rgba(108,92,231,0.2);
        }
        .btn-secondary:hover { background: rgba(108,92,231,0.1); }
        .badge {
          display: inline-block;
          background: rgba(0,214,143,0.12);
          color: #00d68f;
          font-size: 10px;
          font-weight: 700;
          padding: 3px 8px;
          border-radius: 12px;
          margin: 2px;
        }
        .divider { color: #6b6b8a; font-size: 12px; margin: 16px 0; }
        .success {
          background: rgba(0,214,143,0.08);
          border: 1px solid rgba(0,214,143,0.2);
          border-radius: 8px;
          padding: 16px;
          margin-top: 16px;
          color: #00d68f;
          font-size: 13px;
          display: none;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">Mock Provider</div>
        <div class="subtitle">Grok Studio wants to access your account</div>
        <div class="info">
          <strong>App:</strong> ${client_id}<br>
          <strong>Scopes:</strong>
          ${(scope || '').split(' ').map((s: string) => `<span class="badge">${s}</span>`).join(' ')}<br>
          <strong>User:</strong> ${userId}
        </div>

        <a href="${localhostUrl}" class="btn btn-primary" id="grantBtn" onclick="showSuccess()">
          ✓ Grant Access
        </a>

        <div class="divider">— or use deep link directly —</div>

        <a href="${deepLinkUrl}" class="btn btn-secondary">
          Open via grokstudio:// protocol
        </a>

        <div class="success" id="successMsg">
          ✅ Authorization granted! Redirecting to Grok Studio...
        </div>
      </div>
      <script>
        function showSuccess() {
          document.getElementById('successMsg').style.display = 'block';
          document.getElementById('grantBtn').style.opacity = '0.5';
          document.getElementById('grantBtn').innerText = 'Granted ✓';
        }
      </script>
    </body>
    </html>
  `);
});

// GET /oauth/callback-redirect — localhost fallback that triggers the deep link
fastify.get('/oauth/callback-redirect', async (req, reply) => {
    const query = req.query as any;
    const { code, state, redirect_uri } = query;
    const deepLinkUrl = `${redirect_uri}?code=${code}&state=${state}`;

    // Also directly call the backend token exchange via a local POST
    // This bypasses the need for deep link protocol registration
    try {
        const backendResponse = await fetch('http://127.0.0.1:3099/api/health');
        // If backend is reachable, try to trigger callback via IPC
    } catch { }

    reply.type('text/html').send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Authorization Complete</title>
      <style>
        body {
          background: #0a0a14; color: #e8e8f0;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
          display: flex; align-items: center; justify-content: center;
          min-height: 100vh;
        }
        .card {
          background: #12121f; border: 1px solid rgba(0,214,143,0.2);
          border-radius: 16px; padding: 40px; max-width: 440px;
          text-align: center;
        }
        .check { font-size: 48px; margin-bottom: 16px; }
        h2 { color: #00d68f; margin-bottom: 8px; }
        p { color: #6b6b8a; font-size: 14px; line-height: 1.6; }
        .code { 
          background: rgba(108,92,231,0.1); border: 1px solid rgba(108,92,231,0.2);
          border-radius: 8px; padding: 12px; margin: 16px 0;
          font-family: monospace; font-size: 12px; word-break: break-all;
          color: #a29bfe;
        }
        .btn {
          display: block; width: 100%; padding: 14px; border: none;
          border-radius: 10px; font-size: 15px; font-weight: 700;
          cursor: pointer; margin-top: 16px; text-decoration: none;
          text-align: center; background: #6c5ce7; color: white;
        }
        .btn:hover { background: #5f4ed4; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="check">✅</div>
        <h2>Authorization Granted!</h2>
        <p>Click the button below to complete the login in Grok Studio.</p>
        <div class="code">Code: ${code?.slice(0, 16)}...</div>
        <a href="${deepLinkUrl}" class="btn">Open Grok Studio</a>
        <p style="margin-top: 16px; font-size: 12px;">
          If the button doesn't work, the app will try to complete authentication automatically.
        </p>
      </div>
      <script>
        // Auto-redirect via deep link
        setTimeout(() => { window.location.href = "${deepLinkUrl}"; }, 1000);
        
        // Also try direct IPC notification to backend
        fetch("http://127.0.0.1:3099/api/auth/callback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: "${code}", state: "${state}" })
        }).catch(() => {});
      </script>
    </body>
    </html>
  `);
});

// POST /oauth/token
fastify.post('/oauth/token', async (req) => {
    const body = req.body as any;

    if (body.grant_type === 'authorization_code') {
        const stored = authCodes.get(body.code);
        if (!stored) throw { statusCode: 400, message: 'invalid_grant' };

        // Verify PKCE
        const expectedChallenge = crypto
            .createHash('sha256')
            .update(body.code_verifier)
            .digest('base64url');

        if (expectedChallenge !== stored.codeChallenge) {
            throw { statusCode: 400, message: 'invalid_code_verifier' };
        }

        authCodes.delete(body.code);

        const accessToken = `mock_at_${crypto.randomBytes(16).toString('hex')}`;
        const refreshToken = `mock_rt_${crypto.randomBytes(16).toString('hex')}`;

        accessTokens.set(accessToken, {
            userId: stored.userId,
            expiresAt: Date.now() + 3600 * 1000,
        });

        return {
            access_token: accessToken,
            refresh_token: refreshToken,
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'video:generate video:read',
            user_id: stored.userId,
        };
    }

    if (body.grant_type === 'refresh_token') {
        const accessToken = `mock_at_${crypto.randomBytes(16).toString('hex')}`;
        const newRefreshToken = `mock_rt_${crypto.randomBytes(16).toString('hex')}`;

        accessTokens.set(accessToken, {
            userId: 'mock_user',
            expiresAt: Date.now() + 3600 * 1000,
        });

        return {
            access_token: accessToken,
            refresh_token: newRefreshToken,
            expires_in: 3600,
            token_type: 'Bearer',
        };
    }

    throw { statusCode: 400, message: 'unsupported_grant_type' };
});

fastify.post('/oauth/revoke', async () => {
    return { success: true };
});

// ─── Video Generation Endpoints ────────────────────────
function validateToken(req: any): string {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
        throw { statusCode: 401, message: 'Invalid token' };
    }
    const token = auth.slice(7);
    const stored = accessTokens.get(token);
    if (!stored || Date.now() > stored.expiresAt) {
        throw { statusCode: 401, message: 'Token expired' };
    }
    return stored.userId;
}

fastify.post('/api/videos', async (req) => {
    validateToken(req);

    const jobId = `mock_vj_${crypto.randomBytes(8).toString('hex')}`;
    videoJobs.set(jobId, { status: 'processing', progress: 0, createdAt: Date.now() });
    simulateProgress(jobId);

    return { jobId, status: 'processing' };
});

fastify.get('/api/videos/:jobId', async (req) => {
    validateToken(req);
    const { jobId } = req.params as any;

    const job = videoJobs.get(jobId);
    if (!job) throw { statusCode: 404, message: 'Job not found' };

    return {
        jobId,
        status: job.status,
        progress: job.progress,
        videoUrl: job.status === 'completed' ? `https://mock.provider.com/videos/${jobId}.mp4` : undefined,
    };
});

function simulateProgress(jobId: string) {
    const totalTime = 3000 + Math.random() * 5000;
    const steps = 10;
    let step = 0;

    const timer = setInterval(() => {
        step++;
        const job = videoJobs.get(jobId);
        if (!job) { clearInterval(timer); return; }

        if (step >= steps) {
            const success = Math.random() > 0.1;
            job.status = success ? 'completed' : 'failed';
            job.progress = success ? 100 : 0;
            clearInterval(timer);
        } else {
            job.progress = Math.round((step / steps) * 100);
        }
    }, totalTime / steps);
}

// ─── Start ─────────────────────────────────────────────
async function main() {
    // Enable CORS for localhost callbacks
    await fastify.register(import('@fastify/cors'), { origin: true });

    await fastify.listen({ port: PORT, host: '127.0.0.1' });
    console.log(`[MockProvider] ✓ Running on http://127.0.0.1:${PORT}`);
    console.log('[MockProvider] OAuth: /oauth/authorize, /oauth/token, /oauth/revoke');
    console.log('[MockProvider] Video: POST /api/videos, GET /api/videos/:id');
}

main();
