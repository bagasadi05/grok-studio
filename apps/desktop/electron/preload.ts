import { contextBridge, ipcRenderer } from 'electron';

// ─── Strict IPC Bridge ────────────────────────────────
// ONLY typed channels. NO tokens. NO node APIs.

const INVOKE_CHANNELS = [
    'auth.startLogin', 'auth.disconnect', 'auth.connectApiKey', 'auth.getLoginUrl',
    'accounts.list',
    'projects.create', 'projects.list', 'projects.get',
    'dataset.pasteText', 'dataset.importCSV', 'dataset.importImages', 'dataset.list',
    'presets.list', 'presets.create', 'presets.update',
    'batch.start', 'batch.pause', 'batch.resume', 'batch.cancel',
    'batch.get', 'jobs.list',
    'exports.exportCSV', 'exports.bulkDownload',
    'settings.get', 'settings.update',
    'dialog.selectFolder',
] as const;

const EVENT_CHANNELS = [
    'auth:connected', 'auth:error',
    'batch:progress', 'job:update', 'batch:status',
] as const;

type InvokeChannel = typeof INVOKE_CHANNELS[number];
type EventChannel = typeof EVENT_CHANNELS[number];

contextBridge.exposeInMainWorld('api', {
    invoke: (channel: InvokeChannel, ...args: any[]): Promise<any> => {
        if (!INVOKE_CHANNELS.includes(channel)) {
            return Promise.reject(new Error(`Invalid IPC channel: ${channel}`));
        }
        return ipcRenderer.invoke(channel, ...args);
    },

    on: (channel: EventChannel, callback: (data: any) => void): (() => void) => {
        if (!EVENT_CHANNELS.includes(channel)) {
            throw new Error(`Invalid event channel: ${channel}`);
        }
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on(channel, handler);
        return () => ipcRenderer.removeListener(channel, handler);
    },
});

// Type declaration for renderer
export interface ElectronBridgeAPI {
    invoke: (channel: InvokeChannel, ...args: any[]) => Promise<any>;
    on: (channel: EventChannel, callback: (data: any) => void) => () => void;
}
