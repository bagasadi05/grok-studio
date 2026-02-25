import { Queue, Worker as BullWorker, Job as BullJob } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { EventEmitter } from 'events';

const prisma = new PrismaClient();

// ─── Redis Connection ──────────────────────────────────
let connection: IORedis | null = null;
let usingRedis = false;

async function getRedisConnection(): Promise<IORedis | null> {
    try {
        const redis = new IORedis({
            host: process.env.REDIS_HOST || '127.0.0.1',
            port: parseInt(process.env.REDIS_PORT || '6379'),
            maxRetriesPerRequest: 3,
            lazyConnect: true,
            connectTimeout: 3000,
            retryStrategy(times: number) {
                // Stop retrying after 3 attempts
                if (times > 3) return null;
                return Math.min(times * 200, 1000);
            },
            enableOfflineQueue: false,
        });

        // Suppress unhandled error events
        redis.on('error', () => { });

        await redis.connect();
        await redis.ping();
        console.log('[Queue] Connected to Redis');
        usingRedis = true;
        return redis;
    } catch {
        console.log('[Queue] Redis not available, using SQLite fallback');
        return null;
    }
}

// ─── SQLite Queue Fallback ─────────────────────────────
// Simple queue implementation using SQLite when Redis is not available

class SQLiteQueue extends EventEmitter {
    private processing = false;
    private processor: ((job: any) => Promise<any>) | null = null;
    private paused = false;
    private concurrency: number;

    constructor(private name: string, opts: { concurrency?: number } = {}) {
        super();
        this.concurrency = opts.concurrency || 5;
    }

    async add(jobName: string, data: any, opts: any = {}) {
        const jobId = `sqj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        return { id: jobId, data, name: jobName };
    }

    async process(fn: (job: any) => Promise<any>) {
        this.processor = fn;
        this.startProcessing();
    }

    private async startProcessing() {
        if (this.processing) return;
        this.processing = true;

        while (this.processing) {
            if (this.paused || !this.processor) {
                await new Promise(r => setTimeout(r, 1000));
                continue;
            }

            try {
                const jobs = await prisma.videoJob.findMany({
                    where: { status: 'queued' },
                    orderBy: { createdAt: 'asc' },
                    take: this.concurrency,
                });

                if (jobs.length === 0) {
                    await new Promise(r => setTimeout(r, 2000)); // Poll every 2s when idle
                    continue;
                }

                await Promise.allSettled(
                    jobs.map(async (job) => {
                        try {
                            await this.processor!({ id: job.id, data: job, attemptsMade: job.attempts });
                            this.emit('completed', { id: job.id });
                        } catch (err: any) {
                            this.emit('failed', { id: job.id }, err);
                        }
                    })
                );
            } catch (err) {
                console.error('[SQLiteQueue] Processing error:', err);
                await new Promise(r => setTimeout(r, 3000));
            }
        }
    }

    pause() { this.paused = true; }
    resume() { this.paused = false; }
    async close() { this.processing = false; }
}

// ─── Queue Manager ─────────────────────────────────────
let queue: Queue | SQLiteQueue | null = null;

export async function initQueue(): Promise<Queue | SQLiteQueue> {
    if (queue) return queue;

    connection = await getRedisConnection();

    if (connection && usingRedis) {
        queue = new Queue('video-generation', { connection });
    } else {
        // Make sure any failed connection is fully closed
        if (connection) {
            try { connection.disconnect(); } catch { }
            connection = null;
        }
        queue = new SQLiteQueue('video-generation', { concurrency: 5 });
    }

    return queue;
}

export async function addToQueue(jobData: any) {
    const q = await initQueue();
    return q.add('generate-video', jobData, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: false,
        removeOnFail: false,
    });
}

export function isRedisAvailable(): boolean {
    return usingRedis;
}

export async function closeQueue() {
    if (queue) {
        await queue.close();
        queue = null;
    }
    if (connection) {
        try { await connection.quit(); } catch { }
        connection = null;
    }
}
