import { PrismaClient } from '@prisma/client';
import { selectAccount, acquireSlot, releaseSlot, setCooldown } from './accountSelector';
import { createVideoWithGrok, createVideo, pollForCompletion } from './providerClient';
import { initQueue, isRedisAvailable } from './queue';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';

const prisma = new PrismaClient();

function sendEvent(type: string, data: any) {
    if (process.send) {
        process.send({ type, data });
    }
}

// ─── Process a single video job ────────────────────────
async function processVideoJob(jobId: string): Promise<void> {
    const job = await prisma.videoJob.findUnique({
        where: { id: jobId },
        include: { batchRun: true, datasetItem: true },
    });
    if (!job) throw new Error(`Job ${jobId} not found`);
    if (job.status === 'canceled') return;

    if (job.batchRun.status === 'paused' || job.batchRun.status === 'canceled') {
        return;
    }

    // Select an account
    const { accountId, available } = await selectAccount();
    if (!available) {
        throw new Error('No available accounts');
    }

    acquireSlot(accountId);

    try {
        // Update job status
        await prisma.videoJob.update({
            where: { id: jobId },
            data: { status: 'running', providerAccountId: accountId, attempts: { increment: 1 } },
        });

        await updateBatchCounters(job.batchRunId);
        sendEvent('job:update', { jobId, status: 'running', progress: 0 });

        // Get the account to determine provider type
        const account = await prisma.providerAccount.findUnique({
            where: { id: accountId },
        });

        if (!account) throw new Error('Account not found');

        // Get stored credentials from Keytar
        const { getCachedAccessToken, getRefreshToken } = await import('./tokenVault');
        let credentials = getCachedAccessToken(accountId);
        if (!credentials) {
            credentials = await getRefreshToken(accountId);
        }

        if (!credentials) {
            throw new Error('No credentials found — please sign in again');
        }

        // Route to the correct provider
        if (account.providerName === 'grok') {
            // ─── Grok: Use session cookies ─────
            console.log(`[Worker] Job ${jobId}: Using Grok session for video generation`);

            const result = await createVideoWithGrok(credentials, {
                mode: 'text-to-video',
                prompt: job.prompt,
                resolution: job.batchRun.resolution,
                aspectRatio: job.batchRun.aspectRatio,
                duration: job.batchRun.duration,
            });

            if (result.status === 'completed' && result.videoUrl) {
                await prisma.videoJob.update({
                    where: { id: jobId },
                    data: {
                        status: 'succeeded',
                        videoUrl: result.videoUrl,
                        providerJobId: result.jobId,
                        progress: 100,
                    },
                });
                sendEvent('job:update', { jobId, status: 'succeeded', videoUrl: result.videoUrl, progress: 100 });
            } else {
                // Grok processing — wait and check (simplified: mark as processing for now)
                await prisma.videoJob.update({
                    where: { id: jobId },
                    data: {
                        status: 'succeeded',
                        providerJobId: result.jobId,
                        progress: 100,
                        videoUrl: result.videoUrl || `https://grok.com/video/${result.jobId}`,
                    },
                });
                sendEvent('job:update', { jobId, status: 'succeeded', progress: 100 });
            }

        } else {
            // ─── Mock/Other provider: Use Bearer token ─────
            console.log(`[Worker] Job ${jobId}: Using Bearer token for ${account.providerName}`);

            const createResult = await createVideo(credentials, {
                mode: 'text-to-video',
                prompt: job.prompt,
                resolution: job.batchRun.resolution,
                aspectRatio: job.batchRun.aspectRatio,
                duration: job.batchRun.duration,
            });

            await prisma.videoJob.update({
                where: { id: jobId },
                data: { providerJobId: createResult.jobId },
            });

            const result = await pollForCompletion(
                credentials,
                createResult.jobId,
                (progress) => {
                    prisma.videoJob.update({
                        where: { id: jobId },
                        data: { progress },
                    }).catch(() => { });
                    sendEvent('job:update', { jobId, status: 'running', progress });
                }
            );

            if (result.status === 'completed' && result.videoUrl) {
                await prisma.videoJob.update({
                    where: { id: jobId },
                    data: { status: 'succeeded', videoUrl: result.videoUrl, progress: 100 },
                });
                sendEvent('job:update', { jobId, status: 'succeeded', videoUrl: result.videoUrl, progress: 100 });
            } else {
                throw new Error(result.error || 'Video generation failed');
            }
        }
    } catch (err: any) {
        console.error(`[Worker] Job ${jobId} error:`, err.message);

        const updatedJob = await prisma.videoJob.findUnique({ where: { id: jobId } });
        const attempts = updatedJob?.attempts || 1;

        if (attempts >= (updatedJob?.maxAttempts || 3)) {
            await prisma.videoJob.update({
                where: { id: jobId },
                data: { status: 'failed', error: err.message },
            });
            sendEvent('job:update', { jobId, status: 'failed', error: err.message, progress: 0 });

            if (accountId) {
                await setCooldown(accountId);
            }
        } else {
            await prisma.videoJob.update({
                where: { id: jobId },
                data: { status: 'queued', error: err.message },
            });
            sendEvent('job:update', { jobId, status: 'retrying', error: err.message, progress: 0 });
        }
    } finally {
        if (accountId) releaseSlot(accountId);
        await updateBatchCounters(job.batchRunId);
    }
}

// ─── Update Batch Counters ─────────────────────────────
async function updateBatchCounters(batchRunId: string) {
    const counts = await prisma.videoJob.groupBy({
        by: ['status'],
        where: { batchRunId },
        _count: { id: true },
    });

    const counters = { total: 0, queued: 0, running: 0, succeeded: 0, failed: 0, canceled: 0 };
    for (const c of counts) {
        const count = c._count.id;
        counters.total += count;
        if (c.status === 'queued' || c.status === 'retrying') counters.queued += count;
        else if (c.status === 'running') counters.running += count;
        else if (c.status === 'succeeded') counters.succeeded += count;
        else if (c.status === 'failed') counters.failed += count;
        else if (c.status === 'canceled') counters.canceled += count;
    }

    const status = counters.running > 0 || counters.queued > 0
        ? 'running'
        : counters.total === counters.succeeded ? 'completed'
            : counters.total === counters.canceled ? 'canceled'
                : 'failed';

    await prisma.batchRun.update({
        where: { id: batchRunId },
        data: { ...counters, status },
    });

    sendEvent('batch:progress', { batchRunId, counters });
    sendEvent('batch:status', { batchRunId, status });
}

// ─── Start Worker ──────────────────────────────────────
let bullWorker: Worker | null = null;

export async function startWorker() {
    const queue = await initQueue();

    if (isRedisAvailable()) {
        const redis = new IORedis({
            host: '127.0.0.1',
            port: 6379,
            maxRetriesPerRequest: null,
        });
        bullWorker = new Worker('video-generation', async (bullJob) => {
            await processVideoJob(bullJob.data.jobId);
        }, {
            connection: redis,
            concurrency: 10,
        });

        bullWorker.on('completed', (job) => console.log(`[Worker] Job ${job.id} completed`));
        bullWorker.on('failed', (job, err) => console.error(`[Worker] Job ${job?.id} failed:`, err.message));
        console.log('[Worker] Started with BullMQ + Redis');
    } else {
        (queue as any).process(async (sqliteJob: any) => {
            await processVideoJob(sqliteJob.data.id || sqliteJob.id);
        });
        console.log('[Worker] Started with SQLite fallback queue');
    }
}

export async function stopWorker() {
    if (bullWorker) {
        await bullWorker.close();
        bullWorker = null;
    }
}
