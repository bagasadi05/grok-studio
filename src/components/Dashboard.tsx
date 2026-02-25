import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { BatchRun } from '../types';
import { ProgressRing } from './ProgressRing';
import { Play, Pause, XCircle, Download, Plus, Video, RefreshCw } from 'lucide-react';

export function Dashboard() {
    const [batches, setBatches] = useState<BatchRun[]>([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    const fetchBatches = async () => {
        try {
            const data = await api.getBatches();
            setBatches(data);
        } catch (err) {
            console.error('Failed to fetch batches:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBatches();
        const interval = setInterval(fetchBatches, 5000);
        return () => clearInterval(interval);
    }, []);

    // Register IPC listeners
    useEffect(() => {
        if (window.electronAPI) {
            const cleanupBatch = window.electronAPI.onBatchUpdate((event) => {
                setBatches(prev =>
                    prev.map(b =>
                        b.id === event.batchId
                            ? { ...b, status: event.status as any, completed: event.completed ?? b.completed, failed: event.failed ?? b.failed }
                            : b
                    )
                );
            });
            return cleanupBatch;
        }
    }, []);

    const totalJobs = batches.reduce((sum, b) => sum + b.totalJobs, 0);
    const completedJobs = batches.reduce((sum, b) => sum + b.completed, 0);
    const failedJobs = batches.reduce((sum, b) => sum + b.failed, 0);
    const activeBatches = batches.filter(b => b.status === 'running').length;

    const handlePause = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        await api.pauseBatch(id);
        window.electronAPI?.pauseBatch(id);
        fetchBatches();
    };

    const handleResume = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        await api.resumeBatch(id);
        window.electronAPI?.resumeBatch(id);
        fetchBatches();
    };

    const handleCancel = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        if (confirm('Cancel this batch? Running jobs will be stopped.')) {
            await api.cancelBatch(id);
            window.electronAPI?.cancelBatch(id);
            fetchBatches();
        }
    };

    const handleExport = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        try {
            const result = await api.exportBatch(id);
            alert(`ZIP exported: ${result.zipPath}`);
        } catch (err: any) {
            alert(`Export failed: ${err.message}`);
        }
    };

    const getProgress = (b: BatchRun) => b.totalJobs > 0 ? ((b.completed + b.failed) / b.totalJobs) * 100 : 0;

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Dashboard</h1>
                    <p className="page-subtitle">Overview of all batch video generation runs</p>
                </div>
                <div className="flex gap-2">
                    <button className="btn btn-secondary btn-sm" onClick={fetchBatches}>
                        <RefreshCw size={14} /> Refresh
                    </button>
                    <button className="btn btn-primary" onClick={() => navigate('/batch/new')}>
                        <Plus size={16} /> New Batch
                    </button>
                </div>
            </div>

            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-label">Total Batches</div>
                    <div className="stat-value accent">{batches.length}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Active Batches</div>
                    <div className="stat-value warning">{activeBatches}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Completed Jobs</div>
                    <div className="stat-value success">{completedJobs}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Failed Jobs</div>
                    <div className="stat-value danger">{failedJobs}</div>
                </div>
            </div>

            {loading ? (
                <div className="empty-state"><p>Loading batches...</p></div>
            ) : batches.length === 0 ? (
                <div className="empty-state">
                    <Video />
                    <h3>No batch runs yet</h3>
                    <p>Create your first batch to start generating videos at scale</p>
                    <button className="btn btn-primary mt-4" onClick={() => navigate('/batch/new')}>
                        <Plus size={16} /> Create Batch
                    </button>
                </div>
            ) : (
                <div className="flex-col gap-3" style={{ display: 'flex', gap: '12px' }}>
                    {batches.map(batch => (
                        <div
                            key={batch.id}
                            className="batch-card"
                            onClick={() => navigate(`/batch/${batch.id}`)}
                        >
                            <ProgressRing progress={getProgress(batch)} size={64} strokeWidth={5} />
                            <div className="batch-info">
                                <h3>{batch.name}</h3>
                                <p>
                                    <span className={`badge badge-${batch.status}`}>{batch.status}</span>
                                    {' · '}
                                    {new Date(batch.createdAt).toLocaleString()}
                                </p>
                            </div>
                            <div className="flex gap-2 items-center">
                                <div className="batch-stats">
                                    <div className="batch-stat">
                                        <div className="batch-stat-value">{batch.totalJobs}</div>
                                        <div className="batch-stat-label">Total</div>
                                    </div>
                                    <div className="batch-stat">
                                        <div className="batch-stat-value text-success">{batch.completed}</div>
                                        <div className="batch-stat-label">Done</div>
                                    </div>
                                    <div className="batch-stat">
                                        <div className="batch-stat-value text-danger">{batch.failed}</div>
                                        <div className="batch-stat-label">Failed</div>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    {batch.status === 'running' && (
                                        <button className="btn-icon" onClick={(e) => handlePause(e, batch.id)} title="Pause">
                                            <Pause size={16} />
                                        </button>
                                    )}
                                    {batch.status === 'paused' && (
                                        <button className="btn-icon" onClick={(e) => handleResume(e, batch.id)} title="Resume">
                                            <Play size={16} />
                                        </button>
                                    )}
                                    {(batch.status === 'running' || batch.status === 'paused') && (
                                        <button className="btn-icon" onClick={(e) => handleCancel(e, batch.id)} title="Cancel">
                                            <XCircle size={16} />
                                        </button>
                                    )}
                                    {batch.status === 'completed' && (
                                        <button className="btn-icon" onClick={(e) => handleExport(e, batch.id)} title="Export ZIP">
                                            <Download size={16} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
