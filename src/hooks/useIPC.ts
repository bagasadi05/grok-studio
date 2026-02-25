import { useEffect, useRef } from 'react';
import { JobProgressEvent, BatchUpdateEvent, AppErrorEvent } from '../types';

export function useIPC() {
    const cleanupRef = useRef<(() => void)[]>([]);

    const onJobProgress = (callback: (data: JobProgressEvent) => void) => {
        if (window.electronAPI) {
            const cleanup = window.electronAPI.onJobProgress(callback);
            cleanupRef.current.push(cleanup);
        }
    };

    const onBatchUpdate = (callback: (data: BatchUpdateEvent) => void) => {
        if (window.electronAPI) {
            const cleanup = window.electronAPI.onBatchUpdate(callback);
            cleanupRef.current.push(cleanup);
        }
    };

    const onAppError = (callback: (data: AppErrorEvent) => void) => {
        if (window.electronAPI) {
            const cleanup = window.electronAPI.onAppError(callback);
            cleanupRef.current.push(cleanup);
        }
    };

    const pauseBatch = (batchId: string) => window.electronAPI?.pauseBatch(batchId);
    const resumeBatch = (batchId: string) => window.electronAPI?.resumeBatch(batchId);
    const cancelBatch = (batchId: string) => window.electronAPI?.cancelBatch(batchId);
    const selectFolder = () => window.electronAPI?.selectFolder() ?? Promise.resolve(null);
    const encryptToken = (t: string) => window.electronAPI?.encryptToken(t) ?? Promise.resolve(btoa(t));

    useEffect(() => {
        return () => {
            cleanupRef.current.forEach(fn => fn());
            cleanupRef.current = [];
        };
    }, []);

    return { onJobProgress, onBatchUpdate, onAppError, pauseBatch, resumeBatch, cancelBatch, selectFolder, encryptToken };
}
