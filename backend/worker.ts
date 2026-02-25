import { Worker, Job as BullJob } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { getConnection, isUsingInMemory } from './queue';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();

interface VideoJobData {
    jobId: string;
    batchRunId: string;
    accountId: string;
    mode: string;
    prompt: string;
    imageUrl?: string;
    resolution: string;
    aspectRatio: string;
    duration: number;
    encryptedToken: string;
    providerBaseUrl: string;
    outputFolder: string;
}

// Rate limiter per account
const accountRateLimits = new Map<string, { tokens: number; lastRefill: number; maxTokens: number; refillRate: number }>();

function checkRateLimit(accountId: string, maxPerMinute: number): boolean {
    const now = Date.now();
    let limiter = accountRateLimits.get(accountId);

    if (!limiter) {
        limiter = { tokens: maxPerMinute, lastRefill: now, maxTokens: maxPerMinute, refillRate: maxPerMinute };
        accountRateLimits.set(accountId, limiter);
    }

    const elapsed = (now - limiter.lastRefill) / 60000;
    limiter.tokens = Math.min(limiter.maxTokens, limiter.tokens + elapsed * limiter.refillRate);
    limiter.lastRefill = now;

    if (limiter.tokens < 1) return false;
    limiter.tokens -= 1;
    return true;
}

// Concurrency tracker per account
const accountConcurrency = new Map<string, number>();

function acquireConcurrency(accountId: string, max: number): boolean {
    const current = accountConcurrency.get(accountId) || 0;
    if (current >= max) return false;
    accountConcurrency.set(accountId, current + 1);
    return true;
}

function releaseConcurrency(accountId: string) {
    const current = accountConcurrency.get(accountId) || 0;
    accountConcurrency.set(accountId, Math.max(0, current - 1));
}

function sendProgress(type: string, data: any) {
    if (process.send) {
        process.send({ type, data });
    }
}

async function simulateVideoGeneration(data: VideoJobData): Promise<string> {
    // Simulate API call to video generation provider
    // In production, this would call the actual provider API
    const totalSteps = 10;

    for (let step = 1; step <= totalSteps; step++) {
        await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));

        const progress = Math.round((step / totalSteps) * 100);
        await prisma.job.update({
            where: { id: data.jobId },
            data: { progress, status: 'active' },
        });

        sendProgress('job:progress', {
            jobId: data.jobId,
            batchId: data.batchRunId,
            progress,
            status: 'active',
        });
    }

    // Create a placeholder output file
    const outputDir = data.outputFolder;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const fileName = `video_${data.jobId.slice(0, 8)}_${Date.now()}.mp4`;
    const outputPath = path.join(outputDir, fileName);

    // Write a placeholder file (in production, would download from provider)
    fs.writeFileSync(outputPath, `Simulated video for job ${data.jobId}\nPrompt: ${data.prompt}\nResolution: ${data.resolution}\nAspect Ratio: ${data.aspectRatio}\nDuration: ${data.duration}s`);

    return outputPath;
}

async function processVideoJob(bullJob: BullJob<VideoJobData>) {
    const data = bullJob.data;
    const { jobId, batchRunId, accountId } = data;

    try {
        // Get account info for rate limiting
        const account = await prisma.account.findUnique({ where: { id: accountId } });
        if (!account) throw new Error(`Account ${accountId} not found`);

        // Check rate limit
        while (!checkRateLimit(accountId, account.rateLimit)) {
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

        // Check concurrency
        while (!acquireConcurrency(accountId, account.maxConcurrency)) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        // Update job status
        await prisma.job.update({
            where: { id: jobId },
            data: { status: 'active', progress: 0 },
        });

        sendProgress('job:progress', { jobId, batchId: batchRunId, progress: 0, status: 'active' });

        // Generate video
        const outputPath = await simulateVideoGeneration(data);

        // Mark job complete
        await prisma.job.update({
            where: { id: jobId },
            data: { status: 'completed', progress: 100, outputPath },
        });

        // Update batch
        const batch = await prisma.batchRun.update({
            where: { id: batchRunId },
            data: { completed: { increment: 1 } },
        });

        const updatedBatch = await prisma.batchRun.findUnique({ where: { id: batchRunId } });
        if (updatedBatch && updatedBatch.completed + updatedBatch.failed >= updatedBatch.totalJobs) {
            await prisma.batchRun.update({
                where: { id: batchRunId },
                data: { status: 'completed' },
            });
        }

        sendProgress('job:progress', { jobId, batchId: batchRunId, progress: 100, status: 'completed' });
        sendProgress('batch:update', {
            batchId: batchRunId,
            completed: updatedBatch?.completed || 0,
            failed: updatedBatch?.failed || 0,
            status: updatedBatch?.status || 'running',
        });

        releaseConcurrency(accountId);
        return { success: true, outputPath };
    } catch (error: any) {
        releaseConcurrency(accountId);

        const retries = (bullJob.attemptsMade || 0);
        await prisma.job.update({
            where: { id: jobId },
            data: {
                status: retries >= (data as any).maxRetries ? 'failed' : 'retrying',
                error: error.message,
                retries,
            },
        });

        if (retries >= (data as any).maxRetries) {
            const updatedBatch = await prisma.batchRun.update({
                where: { id: batchRunId },
                data: { failed: { increment: 1 } },
            });
            const batch = await prisma.batchRun.findUnique({ where: { id: batchRunId } });
            if (batch && batch.completed + batch.failed >= batch.totalJobs) {
                await prisma.batchRun.update({
                    where: { id: batchRunId },
                    data: { status: batch.failed > 0 ? 'failed' : 'completed' },
                });
            }
        }

        sendProgress('job:progress', { jobId, batchId: batchRunId, progress: 0, status: 'failed', error: error.message });
        throw error;
    }
}

let worker: Worker | null = null;

export async function startWorker() {
    const conn = await getConnection();

    worker = new Worker('video-generation', processVideoJob, {
        connection: conn,
        concurrency: 10,
        limiter: {
            max: 50,
            duration: 60000,
        },
    });

    worker.on('completed', (job) => {
        console.log(`[Worker] Job ${job.id} completed`);
    });

    worker.on('failed', (job, err) => {
        console.error(`[Worker] Job ${job?.id} failed:`, err.message);
    });

    worker.on('error', (err) => {
        console.error('[Worker] Error:', err);
    });

    console.log('[Worker] Started video generation worker');
}

export async function stopWorker() {
    if (worker) {
        await worker.close();
        worker = null;
    }
}

// Paused batches tracker
const pausedBatches = new Set<string>();

export function isPaused(batchId: string): boolean {
    return pausedBatches.has(batchId);
}

export function pauseBatch(batchId: string) {
    pausedBatches.add(batchId);
}

export function resumeBatch(batchId: string) {
    pausedBatches.delete(batchId);
}
