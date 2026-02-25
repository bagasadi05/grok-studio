import { contextBridge, ipcRenderer } from 'electron';

export interface ElectronAPI {
    encryptToken: (plaintext: string) => Promise<string>;
    decryptToken: (encrypted: string) => Promise<string>;
    selectFolder: () => Promise<string | null>;
    pauseBatch: (batchId: string) => void;
    resumeBatch: (batchId: string) => void;
    cancelBatch: (batchId: string) => void;
    onJobProgress: (callback: (data: any) => void) => () => void;
    onBatchUpdate: (callback: (data: any) => void) => () => void;
    onAppError: (callback: (data: any) => void) => () => void;
}

contextBridge.exposeInMainWorld('electronAPI', {
    encryptToken: (plaintext: string) => ipcRenderer.invoke('token:encrypt', plaintext),
    decryptToken: (encrypted: string) => ipcRenderer.invoke('token:decrypt', encrypted),
    selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),

    pauseBatch: (batchId: string) => ipcRenderer.send('batch:pause', { batchId }),
    resumeBatch: (batchId: string) => ipcRenderer.send('batch:resume', { batchId }),
    cancelBatch: (batchId: string) => ipcRenderer.send('batch:cancel', { batchId }),

    onJobProgress: (callback: (data: any) => void) => {
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on('job:progress', handler);
        return () => ipcRenderer.removeListener('job:progress', handler);
    },

    onBatchUpdate: (callback: (data: any) => void) => {
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on('batch:update', handler);
        return () => ipcRenderer.removeListener('batch:update', handler);
    },

    onAppError: (callback: (data: any) => void) => {
        const handler = (_event: any, data: any) => callback(data);
        ipcRenderer.on('app:error', handler);
        return () => ipcRenderer.removeListener('app:error', handler);
    },
} as ElectronAPI);
