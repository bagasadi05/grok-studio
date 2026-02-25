// ─── IPC Client for Renderer ───────────────────────────

interface BridgeAPI {
    invoke: (channel: string, ...args: any[]) => Promise<any>;
    on: (channel: string, callback: (data: any) => void) => () => void;
}

declare global {
    interface Window {
        api?: BridgeAPI;
    }
}

const fallbackApi: BridgeAPI = {
    invoke: async (channel, ...args) => {
        console.warn(`[IPC Fallback] ${channel}`, args);
        return null;
    },
    on: (channel, callback) => {
        console.warn(`[IPC Fallback] Listening: ${channel}`);
        return () => { };
    },
};

function getApi(): BridgeAPI {
    return window.api || fallbackApi;
}

export const ipc = {
    // Auth
    startLogin: (provider: string) => getApi().invoke('auth.startLogin', provider),
    connectApiKey: (data: { providerName: string; apiKey: string; label?: string }) =>
        getApi().invoke('auth.connectApiKey', data),
    disconnect: (id: string) => getApi().invoke('auth.disconnect', id),
    getLoginUrl: () => getApi().invoke('auth.getLoginUrl'),

    // Accounts
    listAccounts: () => getApi().invoke('accounts.list'),

    // Projects
    createProject: (data: { name: string; mode: string }) => getApi().invoke('projects.create', data),
    listProjects: () => getApi().invoke('projects.list'),
    getProject: (id: string) => getApi().invoke('projects.get', id),

    // Dataset
    pasteText: (projectId: string, lines: string[]) => getApi().invoke('dataset.pasteText', projectId, lines),
    importCSV: (projectId: string) => getApi().invoke('dataset.importCSV', projectId),
    importImages: (projectId: string) => getApi().invoke('dataset.importImages', projectId),
    listDataset: (projectId: string) => getApi().invoke('dataset.list', projectId),

    // Presets
    listPresets: () => getApi().invoke('presets.list'),
    createPreset: (data: any) => getApi().invoke('presets.create', data),
    updatePreset: (id: string, data: any) => getApi().invoke('presets.update', id, data),

    // Batch
    startBatch: (projectId: string, presetId: string, settings: any) =>
        getApi().invoke('batch.start', projectId, presetId, settings),
    pauseBatch: (id: string) => getApi().invoke('batch.pause', id),
    resumeBatch: (id: string) => getApi().invoke('batch.resume', id),
    cancelBatch: (id: string) => getApi().invoke('batch.cancel', id),
    getBatch: (id: string) => getApi().invoke('batch.get', id),
    listJobs: (batchId: string) => getApi().invoke('jobs.list', batchId),

    // Exports
    exportCSV: (batchId: string) => getApi().invoke('exports.exportCSV', batchId),
    bulkDownload: (batchId: string) => getApi().invoke('exports.bulkDownload', batchId),

    // Settings
    getSettings: () => getApi().invoke('settings.get'),
    updateSettings: (data: Record<string, string>) => getApi().invoke('settings.update', data),
    selectFolder: () => getApi().invoke('dialog.selectFolder'),

    // Events
    onAuthConnected: (cb: (data: any) => void) => getApi().on('auth:connected', cb),
    onAuthError: (cb: (data: any) => void) => getApi().on('auth:error', cb),
    onBatchProgress: (cb: (data: any) => void) => getApi().on('batch:progress', cb),
    onJobUpdate: (cb: (data: any) => void) => getApi().on('job:update', cb),
    onBatchStatus: (cb: (data: any) => void) => getApi().on('batch:status', cb),
};
