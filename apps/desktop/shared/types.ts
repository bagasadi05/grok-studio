// ─── IPC Contract ──────────────────────────────────────────
// Renderer MUST NOT receive raw access/refresh tokens.

// ─── IPC Invoke Handlers (renderer -> main -> backend) ────
export interface IpcApi {
    // Auth
    'auth.startLogin': (providerName: string) => Promise<{ authUrl: string }>;
    'auth.disconnect': (providerAccountId: string) => Promise<void>;

    // Accounts
    'accounts.list': () => Promise<ProviderAccount[]>;

    // Projects
    'projects.create': (data: CreateProjectInput) => Promise<Project>;
    'projects.list': () => Promise<Project[]>;
    'projects.get': (id: string) => Promise<ProjectDetail>;

    // Dataset
    'dataset.pasteText': (projectId: string, lines: string[]) => Promise<DatasetItem[]>;
    'dataset.importCSV': (projectId: string) => Promise<DatasetItem[]>; // opens file dialog
    'dataset.importImages': (projectId: string) => Promise<DatasetItem[]>; // opens file dialog
    'dataset.list': (projectId: string) => Promise<DatasetItem[]>;

    // Presets
    'presets.list': () => Promise<Preset[]>;
    'presets.create': (data: CreatePresetInput) => Promise<Preset>;
    'presets.update': (id: string, data: Partial<CreatePresetInput>) => Promise<Preset>;

    // Batch
    'batch.start': (projectId: string, presetId: string, settings: BatchSettings) => Promise<BatchRun>;
    'batch.pause': (batchRunId: string) => Promise<void>;
    'batch.resume': (batchRunId: string) => Promise<void>;
    'batch.cancel': (batchRunId: string) => Promise<void>;
    'batch.get': (batchRunId: string) => Promise<BatchRunDetail>;
    'jobs.list': (batchRunId: string) => Promise<VideoJob[]>;

    // Exports
    'exports.exportCSV': (batchRunId: string) => Promise<{ filePath: string }>;
    'exports.bulkDownload': (batchRunId: string) => Promise<{ folderPath: string }>;

    // Settings
    'settings.get': () => Promise<Record<string, string>>;
    'settings.update': (data: Record<string, string>) => Promise<void>;
    'dialog.selectFolder': () => Promise<string | null>;
}

// ─── IPC Events (backend -> main -> renderer) ─────────────
export interface IpcEvents {
    'auth:connected': { providerAccountId: string; label: string };
    'auth:error': { message: string };
    'batch:progress': { batchRunId: string; counters: BatchCounters };
    'job:update': { jobId: string; status: JobStatus; videoUrl?: string; error?: string; progress: number };
    'batch:status': { batchRunId: string; status: BatchStatus };
}

// ─── Models ────────────────────────────────────────────────
export interface ProviderAccount {
    id: string;
    label: string;
    providerName: string;
    providerUserId?: string;
    status: AccountStatus;
    scopes: string;
    concurrencyLimit: number;
    rateLimit: number;
    createdAt: string;
}

export type AccountStatus = 'connected' | 'disconnected' | 'expired' | 'error';

export interface Project {
    id: string;
    name: string;
    mode: VideoMode;
    datasetCount: number;
    createdAt: string;
}

export interface ProjectDetail extends Project {
    datasetItems: DatasetItem[];
    batchRuns: BatchRun[];
}

export interface DatasetItem {
    id: string;
    projectId: string;
    type: 'text' | 'image';
    text?: string;
    imagePath?: string;
    order: number;
}

export interface Preset {
    id: string;
    name: string;
    template: string;
    description: string;
    isDefault: boolean;
    createdAt: string;
}

export interface CreatePresetInput {
    name: string;
    template: string;
    description?: string;
}

export interface CreateProjectInput {
    name: string;
    mode: VideoMode;
}

export interface BatchSettings {
    resolution: Resolution;
    aspectRatio: AspectRatio;
    duration: Duration;
}

export interface BatchRun {
    id: string;
    projectId: string;
    presetId: string;
    status: BatchStatus;
    counters: BatchCounters;
    settings: BatchSettings;
    createdAt: string;
    updatedAt: string;
}

export interface BatchRunDetail extends BatchRun {
    jobs: VideoJob[];
    project: Project;
    preset: Preset;
}

export interface BatchCounters {
    total: number;
    queued: number;
    running: number;
    succeeded: number;
    failed: number;
    canceled: number;
}

export interface VideoJob {
    id: string;
    batchRunId: string;
    datasetItemId: string;
    status: JobStatus;
    prompt: string;
    videoUrl?: string;
    error?: string;
    attempts: number;
    progress: number;
    providerAccountId?: string;
    createdAt: string;
    updatedAt: string;
}

// ─── Enums ─────────────────────────────────────────────────
export type VideoMode = 'text-to-video' | 'image-to-video';
export type BatchStatus = 'pending' | 'running' | 'paused' | 'completed' | 'canceled' | 'failed';
export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled' | 'retrying';
export type Resolution = '480p' | '720p' | '1080p';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:3';
export type Duration = 3 | 5 | 10 | 12 | 15 | 20;

export const RESOLUTIONS: Resolution[] = ['480p', '720p', '1080p'];
export const ASPECT_RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1', '4:3'];
export const DURATIONS: Duration[] = [3, 5, 10, 12, 15, 20];
