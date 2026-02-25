import IORedis from 'ioredis';
import { Queue, Worker, QueueEvents } from 'bullmq';
import { EventEmitter } from 'events';

// In-memory fallback when Redis is not available
class InMemoryRedis extends EventEmitter {
    private store = new Map<string, string>();
    private lists = new Map<string, string[]>();

    async get(key: string) { return this.store.get(key) || null; }
    async set(key: string, value: string) { this.store.set(key, value); return 'OK'; }
    async del(key: string) { this.store.delete(key); return 1; }
    async lpush(key: string, ...values: string[]) {
        if (!this.lists.has(key)) this.lists.set(key, []);
        this.lists.get(key)!.unshift(...values);
        return this.lists.get(key)!.length;
    }
    async rpop(key: string) {
        const list = this.lists.get(key);
        return list ? list.pop() || null : null;
    }
    async llen(key: string) { return this.lists.get(key)?.length || 0; }
    async keys(pattern: string) {
        const regex = new RegExp(pattern.replace('*', '.*'));
        return Array.from(this.store.keys()).filter(k => regex.test(k));
    }
    async ping() { return 'PONG'; }
    async quit() { return 'OK'; }
    duplicate() { return new InMemoryRedis(); }
    status = 'ready';
}

let connection: IORedis | any;
let useInMemory = false;

export async function getConnection(): Promise<IORedis | any> {
    if (connection) return connection;

    try {
        const redis = new IORedis({
            host: '127.0.0.1',
            port: 6379,
            maxRetriesPerRequest: null,
            lazyConnect: true,
            connectTimeout: 3000,
        });
        await redis.connect();
        await redis.ping();
        connection = redis;
        console.log('[Queue] Connected to Redis');
    } catch (err) {
        console.log('[Queue] Redis not available, using in-memory fallback');
        useInMemory = true;
        connection = new InMemoryRedis();
    }

    return connection;
}

export function isUsingInMemory(): boolean {
    return useInMemory;
}

let videoQueue: Queue | null = null;

export async function getQueue(): Promise<Queue> {
    if (videoQueue) return videoQueue;
    const conn = await getConnection();

    if (useInMemory) {
        // For in-memory mode, we'll use a simplified queue
        videoQueue = new Queue('video-generation', {
            connection: conn,
        });
    } else {
        videoQueue = new Queue('video-generation', {
            connection: conn,
        });
    }

    return videoQueue;
}

export async function addJobToQueue(jobData: any) {
    const queue = await getQueue();
    return queue.add('generate-video', jobData, {
        attempts: jobData.maxRetries || 3,
        backoff: {
            type: 'exponential',
            delay: 5000,
        },
        removeOnComplete: false,
        removeOnFail: false,
    });
}

export async function closeQueue() {
    if (videoQueue) {
        await videoQueue.close();
        videoQueue = null;
    }
    if (connection && !useInMemory) {
        await connection.quit();
        connection = null;
    }
}
