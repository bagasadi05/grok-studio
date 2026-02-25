// ─── Electron API ──────────────────────────────────────
export interface ElectronAPI {
    encryptToken: (plaintext: string) => Promise<string>;
    decryptToken: (encrypted: string) => Promise<string>;
    selectFolder: () => Promise<string | null>;
    pauseBatch: (batchId: string) => void;
    resumeBatch: (batchId: string) => void;
    cancelBatch: (batchId: string) => void;
    onJobProgress: (callback: (data: JobProgressEvent) => void) => () => void;
    onBatchUpdate: (callback: (data: BatchUpdateEvent) => void) => () => void;
    onAppError: (callback: (data: AppErrorEvent) => void) => () => void;
}

declare global {
    interface Window {
        electronAPI?: ElectronAPI;
    }
}

// ─── IPC Events ────────────────────────────────────────
export interface JobProgressEvent {
    jobId: string;
    batchId: string;
    progress: number;
    status: string;
    error?: string;
}

export interface BatchUpdateEvent {
    batchId: string;
    completed?: number;
    failed?: number;
    status: string;
}

export interface AppErrorEvent {
    message: string;
    code: string;
}

// ─── Models ────────────────────────────────────────────
export interface Provider {
    id: string;
    name: string;
    type: 'text-to-video' | 'image-to-video' | 'both';
    baseUrl: string;
    accounts?: Account[];
    createdAt: string;
}

export interface Account {
    id: string;
    label: string;
    encryptedToken: string;
    providerId: string;
    provider?: Provider;
    maxConcurrency: number;
    rateLimit: number;
    isActive: boolean;
    createdAt: string;
}

export interface Preset {
    id: string;
    name: string;
    mode: 'text-to-video' | 'image-to-video';
    prompt: string;
    resolution: Resolution;
    aspectRatio: AspectRatio;
    duration: Duration;
    variables: string;
    createdAt: string;
    updatedAt: string;
}

export interface BatchRun {
    id: string;
    name: string;
    status: BatchStatus;
    totalJobs: number;
    completed: number;
    failed: number;
    outputFolder: string;
    presetId?: string;
    preset?: Preset;
    jobs?: Job[];
    createdAt: string;
    updatedAt: string;
}

export interface Job {
    id: string;
    batchRunId: string;
    accountId?: string;
    status: JobStatus;
    mode: string;
    prompt: string;
    imageUrl?: string;
    resolution: string;
    aspectRatio: string;
    duration: number;
    retries: number;
    maxRetries: number;
    error?: string;
    outputPath?: string;
    videoUrl?: string;
    progress: number;
    createdAt: string;
    updatedAt: string;
}

// ─── Enums / Literals ──────────────────────────────────
export type BatchStatus = 'pending' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
export type JobStatus = 'queued' | 'active' | 'completed' | 'failed' | 'cancelled' | 'retrying';
export type Resolution = '480p' | '720p' | '1080p';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
export type Duration = 3 | 5 | 10 | 12 | 15 | 20;
export type VideoMode = 'text-to-video' | 'image-to-video';

export const RESOLUTIONS: Resolution[] = ['480p', '720p', '1080p'];
export const ASPECT_RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1', '4:3'];
export const DURATIONS: Duration[] = [3, 5, 10, 12, 15, 20];
