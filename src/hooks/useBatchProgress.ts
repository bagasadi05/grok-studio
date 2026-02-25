import { useState, useEffect, useCallback, useRef } from 'react';
import { useIPC } from './useIPC';
import { api } from '../lib/api';
import { BatchRun, Job, JobProgressEvent, BatchUpdateEvent } from '../types';

export function useBatchProgress(batchId?: string) {
    const [batch, setBatch] = useState<BatchRun | null>(null);
    const [jobs, setJobs] = useState<Job[]>([]);
    const [loading, setLoading] = useState(false);
    const ipc = useIPC();

    const fetchBatch = useCallback(async () => {
        if (!batchId) return;
        setLoading(true);
        try {
            const data = await api.getBatch(batchId);
            setBatch(data);
            setJobs(data.jobs || []);
        } catch (err) {
            console.error('Failed to fetch batch:', err);
        } finally {
            setLoading(false);
        }
    }, [batchId]);

    useEffect(() => {
        fetchBatch();
    }, [fetchBatch]);

    useEffect(() => {
        if (!batchId) return;

        ipc.onJobProgress((event: JobProgressEvent) => {
            if (event.batchId !== batchId) return;
            setJobs(prev =>
                prev.map(j =>
                    j.id === event.jobId
                        ? { ...j, progress: event.progress, status: event.status as any }
                        : j
                )
            );
        });

        ipc.onBatchUpdate((event: BatchUpdateEvent) => {
            if (event.batchId !== batchId) return;
            setBatch(prev =>
                prev
                    ? {
                        ...prev,
                        status: event.status as any,
                        completed: event.completed ?? prev.completed,
                        failed: event.failed ?? prev.failed,
                    }
                    : prev
            );
        });
    }, [batchId]);

    return { batch, jobs, loading, refresh: fetchBatch };
}
