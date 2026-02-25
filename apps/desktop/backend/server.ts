import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from '@prisma/client';
import { startWorker, stopWorker } from './services/worker';
import { closeQueue, isRedisAvailable } from './services/queue';
import { DEFAULT_PRESETS } from './services/promptTemplate';
import { execSync } from 'child_process';
import path from 'path';

// Import route handlers
import { registerAuthRoutes, registerAuthCallbackRoute } from './routes/auth';
import { registerAccountRoutes } from './routes/accounts';
import { registerProjectRoutes } from './routes/projects';
import { registerDatasetRoutes } from './routes/dataset';
import { registerPresetRoutes } from './routes/presets';
import { registerBatchRoutes } from './routes/batch';
import { registerExportRoutes } from './routes/exports';

// ─── Auto-Initialize Database ─────────────────────────
// Run prisma db push to create/update tables for the current DATABASE_URL
function initDatabase() {
    try {
        const schemaPath = path.join(__dirname, '..', 'apps', 'desktop', 'backend', 'prisma', 'schema.prisma');
        console.log(`[Server] Initializing database...`);
        console.log(`[Server] DATABASE_URL: ${process.env.DATABASE_URL}`);
        console.log(`[Server] Schema path: ${schemaPath}`);

        execSync(`npx prisma db push --schema="${schemaPath}" --skip-generate --accept-data-loss`, {
            stdio: 'pipe',
            env: process.env,
            cwd: path.join(__dirname, '..'),
        });
        console.log('[Server] Database initialized successfully');
    } catch (err: any) {
        console.error('[Server] Database init error:', err.stderr?.toString() || err.message);
        // Try to continue anyway — tables might already exist
    }
}

initDatabase();

const prisma = new PrismaClient();
const fastify = Fastify({ logger: false });

// ─── IPC Message Handler ──────────────────────────────
// Handle messages from Electron main process
process.on('message', async (msg: any) => {
    if (msg.type === 'ipc') {
        try {
            const result = await handleIpcRequest(msg.channel, msg.args || []);
            if (process.send) {
                process.send({ requestId: msg.requestId, result });
            }
        } catch (err: any) {
            if (process.send) {
                process.send({ requestId: msg.requestId, error: err.message });
            }
        }
    } else if (msg.type === 'auth:callback') {
        // Handle OAuth callback from deep link
        try {
            const { handleCallback } = await import('./services/oauthPkce');
            const result = await handleCallback(msg.data.code, msg.data.state);
            if (process.send) {
                process.send({ type: 'auth:connected', data: result });
            }
        } catch (err: any) {
            if (process.send) {
                process.send({ type: 'auth:error', data: { message: err.message } });
            }
        }
    } else if (msg.type === 'auth:grok-session') {
        // Handle Grok web login — cookies + tokens from BrowserWindow
        try {
            const { cookies, csrfToken, bearerToken, cookieCount, cookieNames } = msg.data;
            const { storeRefreshToken, cacheAccessToken } = await import('./services/tokenVault');
            const crypto = await import('crypto');
            const userId = `grok_${crypto.randomBytes(4).toString('hex')}`;

            // Store as structured JSON so worker can access all fields
            const sessionData = JSON.stringify({
                cookies,
                csrfToken: csrfToken || '',
                bearerToken: bearerToken || '',
                capturedAt: Date.now(),
            });

            // Create or update provider account
            let account = await prisma.providerAccount.findFirst({
                where: { providerName: 'grok', status: 'connected' },
            });

            if (account) {
                account = await prisma.providerAccount.update({
                    where: { id: account.id },
                    data: {
                        status: 'connected',
                        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                    },
                });
            } else {
                account = await prisma.providerAccount.create({
                    data: {
                        label: 'Grok Account',
                        providerName: 'grok',
                        providerUserId: userId,
                        status: 'connected',
                        scopes: 'video:generate',
                        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                    },
                });
            }

            // Store session data in Keytar
            await storeRefreshToken(account.id, sessionData);
            cacheAccessToken(account.id, sessionData, 30 * 24 * 60 * 60);

            console.log(`[Server] Grok session stored: ${cookieCount || 0} cookies, csrf=${csrfToken ? 'yes' : 'no'}, bearer=${bearerToken ? 'yes' : 'no'}`);
            console.log(`[Server] Cookie names: ${(cookieNames || []).join(', ')}`);

            if (process.send) {
                process.send({
                    type: 'auth:connected',
                    data: { providerAccountId: account.id, label: account.label },
                });
            }
        } catch (err: any) {
            console.error('[Server] Grok session error:', err);
            if (process.send) {
                process.send({ type: 'auth:error', data: { message: err.message } });
            }
        }
    }
});

// ─── IPC Request Router ───────────────────────────────
const ipcHandlers: Record<string, (...args: any[]) => Promise<any>> = {};

function registerHandler(channel: string, handler: (...args: any[]) => Promise<any>) {
    ipcHandlers[channel] = handler;
}

async function handleIpcRequest(channel: string, args: any[]): Promise<any> {
    const handler = ipcHandlers[channel];
    if (!handler) throw new Error(`Unknown IPC channel: ${channel}`);
    return handler(...args);
}

// ─── Seed Default Presets ─────────────────────────────
async function seedPresets() {
    const count = await prisma.preset.count({ where: { isDefault: true } });
    if (count === 0) {
        for (const preset of DEFAULT_PRESETS) {
            await prisma.preset.create({
                data: {
                    name: preset.name,
                    template: preset.template,
                    description: preset.description,
                    isDefault: true,
                },
            });
        }
        console.log('[Server] Seeded 6 default presets');
    }
}

// ─── Server Init ──────────────────────────────────────
async function main() {
    try {
        await fastify.register(cors, { origin: true });

        // Register routes (each registers IPC handlers)
        registerAuthRoutes(registerHandler, prisma);
        registerAccountRoutes(registerHandler, prisma);
        registerProjectRoutes(registerHandler, prisma);
        registerDatasetRoutes(registerHandler, prisma);
        registerPresetRoutes(registerHandler, prisma);
        registerBatchRoutes(registerHandler, prisma);
        registerExportRoutes(registerHandler, prisma);

        // Direct HTTP callback for OAuth (bypasses deep link)
        registerAuthCallbackRoute(fastify, prisma);

        // Settings handlers
        registerHandler('settings.get', async () => {
            const settings = await prisma.setting.findMany();
            const result: Record<string, string> = {};
            settings.forEach(s => { result[s.key] = s.value; });
            result._queueBackend = isRedisAvailable() ? 'redis' : 'sqlite';
            return result;
        });

        registerHandler('settings.update', async (data: Record<string, string>) => {
            for (const [key, value] of Object.entries(data)) {
                await prisma.setting.upsert({
                    where: { key },
                    update: { value },
                    create: { key, value },
                });
            }
        });

        // Health endpoint
        fastify.get('/api/health', async () => ({
            status: 'ok',
            queue: isRedisAvailable() ? 'redis' : 'sqlite-fallback',
        }));

        // Seed & start
        await seedPresets();
        await startWorker();
        await fastify.listen({ port: 3099, host: '127.0.0.1' });
        console.log('[Server] Listening on http://127.0.0.1:3099');
    } catch (err) {
        console.error('[Server] Failed to start:', err);
        process.exit(1);
    }
}

process.on('SIGTERM', async () => {
    await stopWorker();
    await closeQueue();
    await fastify.close();
    await prisma.$disconnect();
    process.exit(0);
});

main();
