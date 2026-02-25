import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { getQueue, addJobToQueue, closeQueue, isUsingInMemory } from './queue';
import { startWorker, stopWorker, pauseBatch, resumeBatch } from './worker';
import archiver from 'archiver';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();
const fastify = Fastify({ logger: true });

async function buildServer() {
    await fastify.register(cors, { origin: true });

    // ─── Health ───────────────────────────────────────────
    fastify.get('/api/health', async () => {
        return { status: 'ok', queue: isUsingInMemory() ? 'in-memory' : 'redis', timestamp: new Date().toISOString() };
    });

    // ─── Providers ────────────────────────────────────────
    fastify.get('/api/providers', async () => {
        return prisma.provider.findMany({ include: { accounts: { select: { id: true, label: true, isActive: true, maxConcurrency: true, rateLimit: true } } } });
    });

    fastify.post('/api/providers', async (req) => {
        const { name, type, baseUrl } = req.body as any;
        return prisma.provider.create({ data: { id: uuidv4(), name, type, baseUrl } });
    });

    fastify.put('/api/providers/:id', async (req) => {
        const { id } = req.params as any;
        const { name, type, baseUrl } = req.body as any;
        return prisma.provider.update({ where: { id }, data: { name, type, baseUrl } });
    });

    fastify.delete('/api/providers/:id', async (req) => {
        const { id } = req.params as any;
        await prisma.provider.delete({ where: { id } });
        return { success: true };
    });

    // ─── Accounts ─────────────────────────────────────────
    fastify.get('/api/accounts', async () => {
        const accounts = await prisma.account.findMany({ include: { provider: true } });
        return accounts.map(a => ({ ...a, encryptedToken: '••••••••' }));
    });

    fastify.post('/api/accounts', async (req) => {
        const { label, encryptedToken, providerId, maxConcurrency, rateLimit } = req.body as any;
        return prisma.account.create({
            data: { id: uuidv4(), label, encryptedToken, providerId, maxConcurrency: maxConcurrency || 3, rateLimit: rateLimit || 60 },
        });
    });

    fastify.put('/api/accounts/:id', async (req) => {
        const { id } = req.params as any;
        const data = req.body as any;
        if (data.encryptedToken === '••••••••') delete data.encryptedToken;
        return prisma.account.update({ where: { id }, data });
    });

    fastify.delete('/api/accounts/:id', async (req) => {
        const { id } = req.params as any;
        await prisma.account.delete({ where: { id } });
        return { success: true };
    });

    // ─── Presets ──────────────────────────────────────────
    fastify.get('/api/presets', async () => {
        return prisma.preset.findMany({ orderBy: { updatedAt: 'desc' } });
    });

    fastify.post('/api/presets', async (req) => {
        const body = req.body as any;
        return prisma.preset.create({
            data: { id: uuidv4(), ...body, variables: JSON.stringify(body.variables || []) },
        });
    });

    fastify.put('/api/presets/:id', async (req) => {
        const { id } = req.params as any;
        const body = req.body as any;
        if (body.variables) body.variables = JSON.stringify(body.variables);
        return prisma.preset.update({ where: { id }, data: body });
    });

    fastify.delete('/api/presets/:id', async (req) => {
        const { id } = req.params as any;
        await prisma.preset.delete({ where: { id } });
        return { success: true };
    });

    // ─── Batch Runs ───────────────────────────────────────
    fastify.get('/api/batches', async () => {
        return prisma.batchRun.findMany({
            include: { preset: true, _count: { select: { jobs: true } } },
            orderBy: { createdAt: 'desc' },
        });
    });

    fastify.get('/api/batches/:id', async (req) => {
        const { id } = req.params as any;
        return prisma.batchRun.findUnique({
            where: { id },
            include: {
                preset: true,
                jobs: { orderBy: { createdAt: 'asc' }, take: 100 },
            },
        });
    });

    fastify.post('/api/batches', async (req) => {
        const body = req.body as any;
        const { name, prompts, mode, resolution, aspectRatio, duration, outputFolder, presetId, imageUrls } = body;

        // Get active accounts
        const accounts = await prisma.account.findMany({ where: { isActive: true }, include: { provider: true } });
        if (accounts.length === 0) {
            throw { statusCode: 400, message: 'No active accounts configured. Please add at least one account.' };
        }

        const batchId = uuidv4();
        const totalJobs = prompts.length;

        // Create batch run
        const batchRun = await prisma.batchRun.create({
            data: {
                id: batchId,
                name: name || `Batch ${new Date().toLocaleString()}`,
                totalJobs,
                outputFolder,
                presetId: presetId || null,
                status: 'running',
            },
        });

        // Create jobs and enqueue them
        for (let i = 0; i < prompts.length; i++) {
            const account = accounts[i % accounts.length]; // Round-robin across accounts
            const jobId = uuidv4();

            await prisma.job.create({
                data: {
                    id: jobId,
                    batchRunId: batchId,
                    accountId: account.id,
                    mode,
                    prompt: prompts[i],
                    imageUrl: imageUrls?.[i] || null,
                    resolution,
                    aspectRatio,
                    duration,
                    status: 'queued',
                },
            });

            await addJobToQueue({
                jobId,
                batchRunId: batchId,
                accountId: account.id,
                mode,
                prompt: prompts[i],
                imageUrl: imageUrls?.[i] || null,
                resolution,
                aspectRatio,
                duration,
                encryptedToken: account.encryptedToken,
                providerBaseUrl: account.provider.baseUrl,
                outputFolder,
                maxRetries: 3,
            });
        }

        return batchRun;
    });

    fastify.post('/api/batches/:id/pause', async (req) => {
        const { id } = req.params as any;
        pauseBatch(id);
        await prisma.batchRun.update({ where: { id }, data: { status: 'paused' } });
        sendToMain('batch:update', { batchId: id, status: 'paused' });
        return { success: true };
    });

    fastify.post('/api/batches/:id/resume', async (req) => {
        const { id } = req.params as any;
        resumeBatch(id);
        await prisma.batchRun.update({ where: { id }, data: { status: 'running' } });
        sendToMain('batch:update', { batchId: id, status: 'running' });
        return { success: true };
    });

    fastify.post('/api/batches/:id/cancel', async (req) => {
        const { id } = req.params as any;
        await prisma.job.updateMany({
            where: { batchRunId: id, status: { in: ['queued', 'active', 'retrying'] } },
            data: { status: 'cancelled' },
        });
        await prisma.batchRun.update({ where: { id }, data: { status: 'cancelled' } });
        sendToMain('batch:update', { batchId: id, status: 'cancelled' });
        return { success: true };
    });

    // ─── Jobs ─────────────────────────────────────────────
    fastify.get('/api/batches/:id/jobs', async (req) => {
        const { id } = req.params as any;
        const query = req.query as any;
        const take = parseInt(query.limit) || 50;
        const skip = parseInt(query.offset) || 0;
        return prisma.job.findMany({
            where: { batchRunId: id },
            orderBy: { createdAt: 'asc' },
            take,
            skip,
        });
    });

    fastify.post('/api/jobs/:id/retry', async (req) => {
        const { id } = req.params as any;
        const job = await prisma.job.findUnique({ where: { id }, include: { account: { include: { provider: true } } } });
        if (!job || !job.account) throw { statusCode: 404, message: 'Job or account not found' };

        await prisma.job.update({ where: { id }, data: { status: 'queued', retries: 0, error: null, progress: 0 } });

        await addJobToQueue({
            jobId: id,
            batchRunId: job.batchRunId,
            accountId: job.accountId!,
            mode: job.mode,
            prompt: job.prompt,
            imageUrl: job.imageUrl,
            resolution: job.resolution,
            aspectRatio: job.aspectRatio,
            duration: job.duration,
            encryptedToken: job.account.encryptedToken,
            providerBaseUrl: job.account.provider.baseUrl,
            outputFolder: (await prisma.batchRun.findUnique({ where: { id: job.batchRunId } }))?.outputFolder || '',
            maxRetries: job.maxRetries,
        });

        return { success: true };
    });

    // ─── Export ZIP ───────────────────────────────────────
    fastify.post('/api/batches/:id/export', async (req, reply) => {
        const { id } = req.params as any;
        const batch = await prisma.batchRun.findUnique({ where: { id } });
        if (!batch) throw { statusCode: 404, message: 'Batch not found' };

        const jobs = await prisma.job.findMany({
            where: { batchRunId: id, status: 'completed', outputPath: { not: null } },
        });

        const zipPath = path.join(batch.outputFolder, `batch_${id.slice(0, 8)}_export.zip`);
        const output = fs.createWriteStream(zipPath);
        const archive = archiver('zip', { zlib: { level: 5 } });

        return new Promise((resolve, reject) => {
            output.on('close', () => resolve({ success: true, zipPath, size: archive.pointer() }));
            archive.on('error', (err: Error) => reject(err));
            archive.pipe(output);

            for (const job of jobs) {
                if (job.outputPath && fs.existsSync(job.outputPath)) {
                    archive.file(job.outputPath, { name: path.basename(job.outputPath) });
                }
            }

            archive.finalize();
        });
    });

    // ─── Settings ─────────────────────────────────────────
    fastify.get('/api/settings', async () => {
        const settings = await prisma.setting.findMany();
        const result: Record<string, string> = {};
        settings.forEach(s => { result[s.key] = s.value; });
        return result;
    });

    fastify.put('/api/settings', async (req) => {
        const body = req.body as Record<string, string>;
        for (const [key, value] of Object.entries(body)) {
            await prisma.setting.upsert({
                where: { key },
                update: { value },
                create: { key, value },
            });
        }
        return { success: true };
    });

    return fastify;
}

function sendToMain(type: string, data: any) {
    if (process.send) {
        process.send({ type, data });
    }
}

// Handle messages from main process
process.on('message', async (msg: any) => {
    if (msg.type === 'batch:pause') {
        pauseBatch(msg.data.batchId);
        await prisma.batchRun.update({ where: { id: msg.data.batchId }, data: { status: 'paused' } });
    } else if (msg.type === 'batch:resume') {
        resumeBatch(msg.data.batchId);
        await prisma.batchRun.update({ where: { id: msg.data.batchId }, data: { status: 'running' } });
    } else if (msg.type === 'batch:cancel') {
        await prisma.job.updateMany({
            where: { batchRunId: msg.data.batchId, status: { in: ['queued', 'active', 'retrying'] } },
            data: { status: 'cancelled' },
        });
        await prisma.batchRun.update({ where: { id: msg.data.batchId }, data: { status: 'cancelled' } });
    }
});

// Start
async function main() {
    try {
        await buildServer();
        await startWorker();
        await fastify.listen({ port: 3099, host: '127.0.0.1' });
        console.log('[Server] Listening on http://127.0.0.1:3099');
    } catch (err) {
        console.error('[Server] Failed to start:', err);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('[Server] Shutting down...');
    await stopWorker();
    await closeQueue();
    await fastify.close();
    await prisma.$disconnect();
    process.exit(0);
});

main();
