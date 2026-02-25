import { PrismaClient } from '@prisma/client';
import { startLogin, disconnect, handleCallback } from '../services/oauthPkce';
import crypto from 'crypto';

export function registerAuthRoutes(
    register: (channel: string, handler: (...args: any[]) => Promise<any>) => void,
    prisma: PrismaClient
) {
    // OAuth PKCE flow (for MockProvider / OAuth-compatible providers)
    register('auth.startLogin', async (providerName: string) => {
        return startLogin(providerName);
    });

    // Direct API key connection (for real Grok/xAI and similar providers)
    register('auth.connectApiKey', async (data: {
        providerName: string;
        apiKey: string;
        label?: string;
    }) => {
        const { storeRefreshToken, cacheAccessToken } = await import('../services/tokenVault');

        // Validate API key by making a test request
        const baseUrl = process.env.PROVIDER_API_BASE_URL || 'https://api.x.ai/v1';
        let userId = `user_${crypto.randomBytes(4).toString('hex')}`;

        try {
            // Try to validate the key (xAI uses /models endpoint)
            const testResponse = await fetch(`${baseUrl}/models`, {
                headers: { 'Authorization': `Bearer ${data.apiKey}` },
            });

            if (testResponse.ok) {
                const models = await testResponse.json() as any;
                console.log('[Auth] API key validated successfully');
            } else if (testResponse.status === 401) {
                throw new Error('Invalid API key — check your key at accounts.x.ai');
            }
            // Accept 404 or other codes too — some providers don't have /models
        } catch (err: any) {
            if (err.message.includes('Invalid API key')) throw err;
            // Network errors are OK for mock/local testing
            console.log('[Auth] Could not validate API key (provider may be offline)');
        }

        // Create account
        const account = await prisma.providerAccount.create({
            data: {
                label: data.label || `${data.providerName} Account`,
                providerName: data.providerName,
                providerUserId: userId,
                status: 'connected',
                scopes: 'api',
                expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
            },
        });

        // Store API key securely in Keytar (same as refresh token storage)
        await storeRefreshToken(account.id, data.apiKey);
        // Also cache as access token (API keys don't expire like OAuth tokens)
        cacheAccessToken(account.id, data.apiKey, 365 * 24 * 60 * 60);

        return { providerAccountId: account.id, label: account.label };
    });

    // Disconnect
    register('auth.disconnect', async (providerAccountId: string) => {
        await disconnect(providerAccountId);
    });

    // Open xAI sign-in page (opens in system browser)
    register('auth.getLoginUrl', async () => {
        return { url: 'https://accounts.x.ai/sign-in?redirect=grok-com' };
    });
}

// ─── Direct HTTP Callback (for when deep link doesn't work) ────
export function registerAuthCallbackRoute(
    fastifyInstance: any,
    prisma: PrismaClient
) {
    // POST /api/auth/callback — called by MockProvider's consent page
    fastifyInstance.post('/api/auth/callback', async (req: any, reply: any) => {
        const { code, state } = req.body as any;
        if (!code || !state) {
            return reply.status(400).send({ error: 'Missing code or state' });
        }

        try {
            const result = await handleCallback(code, state);

            // Send event to Electron via parent process IPC
            if (process.send) {
                process.send({ type: 'auth:connected', data: result });
            }

            return { success: true, ...result };
        } catch (err: any) {
            if (process.send) {
                process.send({ type: 'auth:error', data: { message: err.message } });
            }
            return reply.status(400).send({ error: err.message });
        }
    });
}
