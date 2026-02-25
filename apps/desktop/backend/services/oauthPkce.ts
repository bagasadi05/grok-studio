import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ─── PKCE Helpers ──────────────────────────────────────
function generateCodeVerifier(length = 64): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const array = crypto.randomBytes(length);
    return Array.from(array).map(b => chars[b % chars.length]).join('').slice(0, length);
}

function generateCodeChallenge(verifier: string): string {
    return crypto
        .createHash('sha256')
        .update(verifier)
        .digest('base64url');
}

function generateState(): string {
    return crypto.randomBytes(32).toString('hex');
}

// ─── OAuth Config ──────────────────────────────────────
interface OAuthConfig {
    authorizeUrl: string;
    tokenUrl: string;
    revokeUrl?: string;
    clientId: string;
    redirectUri: string;
    scopes: string[];
}

function getProviderConfig(providerName: string): OAuthConfig {
    // Use environment variables or defaults for mock
    return {
        authorizeUrl: process.env.OAUTH_AUTHORIZE_URL || 'http://localhost:3098/oauth/authorize',
        tokenUrl: process.env.OAUTH_TOKEN_URL || 'http://localhost:3098/oauth/token',
        revokeUrl: process.env.OAUTH_REVOKE_URL || 'http://localhost:3098/oauth/revoke',
        clientId: process.env.CLIENT_ID || 'grokstudio-client',
        redirectUri: process.env.REDIRECT_URI || 'grokstudio://auth/callback',
        scopes: ['video:generate', 'video:read'],
    };
}

// ─── Start Login ───────────────────────────────────────
export async function startLogin(providerName: string): Promise<{ authUrl: string }> {
    const config = getProviderConfig(providerName);
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);
    const state = generateState();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min TTL

    // Store in DB
    await prisma.oAuthState.create({
        data: {
            state,
            codeVerifier,
            providerName,
            expiresAt,
        },
    });

    // Build authorization URL
    const params = new URLSearchParams({
        response_type: 'code',
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        scope: config.scopes.join(' '),
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
    });

    return { authUrl: `${config.authorizeUrl}?${params.toString()}` };
}

// ─── Handle Callback ───────────────────────────────────
export async function handleCallback(code: string, state: string): Promise<{
    providerAccountId: string;
    label: string;
}> {
    // Validate state
    const oauthState = await prisma.oAuthState.findUnique({ where: { state } });
    if (!oauthState) throw new Error('Invalid OAuth state');
    if (oauthState.used) throw new Error('OAuth state already used');
    if (new Date() > oauthState.expiresAt) throw new Error('OAuth state expired');

    // Mark state as used
    await prisma.oAuthState.update({
        where: { state },
        data: { used: true },
    });

    const config = getProviderConfig(oauthState.providerName);

    // Exchange code for tokens
    const tokenResponse = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: config.redirectUri,
            client_id: config.clientId,
            code_verifier: oauthState.codeVerifier,
        }),
    });

    if (!tokenResponse.ok) {
        const err = await tokenResponse.text();
        throw new Error(`Token exchange failed: ${err}`);
    }

    const tokens = await tokenResponse.json() as {
        access_token: string;
        refresh_token?: string;
        expires_in: number;
        scope?: string;
        user_id?: string;
    };

    // Store refresh token in Keytar
    const { storeRefreshToken, cacheAccessToken } = await import('./tokenVault');
    const providerUserId = tokens.user_id || `user_${crypto.randomBytes(4).toString('hex')}`;

    // Create or update provider account
    let account = await prisma.providerAccount.findFirst({
        where: { providerName: oauthState.providerName, providerUserId },
    });

    if (account) {
        account = await prisma.providerAccount.update({
            where: { id: account.id },
            data: {
                status: 'connected',
                scopes: tokens.scope || '',
                expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
            },
        });
    } else {
        account = await prisma.providerAccount.create({
            data: {
                label: `${oauthState.providerName} Account`,
                providerName: oauthState.providerName,
                providerUserId,
                status: 'connected',
                scopes: tokens.scope || '',
                expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
            },
        });
    }

    // Store tokens securely
    if (tokens.refresh_token) {
        await storeRefreshToken(account.id, tokens.refresh_token);
    }
    cacheAccessToken(account.id, tokens.access_token, tokens.expires_in);

    // Cleanup expired states
    await prisma.oAuthState.deleteMany({
        where: { expiresAt: { lt: new Date() } },
    });

    return { providerAccountId: account.id, label: account.label };
}

// ─── Disconnect ────────────────────────────────────────
export async function disconnect(providerAccountId: string): Promise<void> {
    const account = await prisma.providerAccount.findUnique({ where: { id: providerAccountId } });
    if (!account) throw new Error('Account not found');

    const config = getProviderConfig(account.providerName);

    // Try to revoke at provider
    if (config.revokeUrl) {
        try {
            const { getRefreshToken } = await import('./tokenVault');
            const refreshToken = await getRefreshToken(providerAccountId);
            if (refreshToken) {
                await fetch(config.revokeUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        token: refreshToken,
                        client_id: config.clientId,
                    }),
                });
            }
        } catch (err) {
            console.error('Revoke failed (non-critical):', err);
        }
    }

    // Delete from Keytar + mark disconnected
    const { deleteRefreshToken, clearAccessToken } = await import('./tokenVault');
    await deleteRefreshToken(providerAccountId);
    clearAccessToken(providerAccountId);

    await prisma.providerAccount.update({
        where: { id: providerAccountId },
        data: { status: 'disconnected' },
    });
}

// ─── Refresh Access Token ──────────────────────────────
export async function refreshAccessToken(providerAccountId: string): Promise<string> {
    const { getRefreshToken, storeRefreshToken, cacheAccessToken, getCachedAccessToken } = await import('./tokenVault');

    // Check cache first
    const cached = getCachedAccessToken(providerAccountId);
    if (cached) return cached;

    const account = await prisma.providerAccount.findUnique({ where: { id: providerAccountId } });
    if (!account) throw new Error('Account not found');

    const refreshToken = await getRefreshToken(providerAccountId);
    if (!refreshToken) throw new Error('No refresh token available');

    const config = getProviderConfig(account.providerName);

    const response = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
            client_id: config.clientId,
        }),
    });

    if (!response.ok) {
        await prisma.providerAccount.update({
            where: { id: providerAccountId },
            data: { status: 'expired' },
        });
        throw new Error('Token refresh failed');
    }

    const tokens = await response.json() as any;

    // Rotation-safe: if new refresh token returned, overwrite
    if (tokens.refresh_token) {
        await storeRefreshToken(providerAccountId, tokens.refresh_token);
    }

    cacheAccessToken(providerAccountId, tokens.access_token, tokens.expires_in);

    await prisma.providerAccount.update({
        where: { id: providerAccountId },
        data: {
            status: 'connected',
            expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
        },
    });

    return tokens.access_token;
}
