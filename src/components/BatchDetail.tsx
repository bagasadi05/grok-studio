import { useParams, useNavigate } from 'react-router-dom';
import { useBatchProgress } from '../hooks/useBatchProgress';
import { ProgressRing } from './ProgressRing';
import { api } from '../lib/api';
import { Job } from '../types';
import { ArrowLeft, Pause, Play, XCircle, Download, RotateCcw } from 'lucide-react';

export function BatchDetail() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { batch, jobs, loading, refresh } = useBatchProgress(id);

    if (loading || !batch) {
        return <div className="empty-state"><p>Loading batch details...</p></div>;
    }

    const progress = batch.totalJobs > 0 ? ((batch.completed + batch.failed) / batch.totalJobs) * 100 : 0;

    const handlePause = async () => {
        await api.pauseBatch(batch.id);
        window.electronAPI?.pauseBatch(batch.id);
        refresh();
    };

    const handleResume = async () => {
        await api.resumeBatch(batch.id);
        window.electronAPI?.resumeBatch(batch.id);
        refresh();
    };

    const handleCancel = async () => {
        if (confirm('Cancel this batch?')) {
            await api.cancelBatch(batch.id);
            window.electronAPI?.cancelBatch(batch.id);
            refresh();
        }
    };

    const handleExport = async () => {
        try {
            const result = await api.exportBatch(batch.id);
            alert(`ZIP exported to: ${result.zipPath}`);
        } catch (err: any) {
            alert(`Export failed: ${err.message}`);
        }
    };

    const handleRetryJob = async (jobId: string) => {
        await api.retryJob(jobId);
        refresh();
    };

    const getStatusColor = (status: string) => {
        const colors: Record<string, string> = {
            completed: 'var(--success)',
            failed: 'var(--danger)',
            active: 'var(--warning)',
            queued: 'var(--info)',
            retrying: 'var(--warning)',
            cancelled: 'var(--text-muted)',
        };
        return colors[status] || 'var(--text-muted)';
    };

    return (
        <div>
            <div className="page-header">
                <button className="btn btn-secondary btn-sm mb-4" onClick={() => navigate('/')}>
                    <ArrowLeft size={14} /> Back to Dashboard
                </button>
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="page-title">{batch.name}</h1>
                        <p className="page-subtitle">
                            <span className={`badge badge-${batch.status}`}>{batch.status}</span>
                            {' · Created '}{new Date(batch.createdAt).toLocaleString()}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        {batch.status === 'running' && (
                            <button className="btn btn-secondary" onClick={handlePause}><Pause size={16} /> Pause</button>
                        )}
                        {batch.status === 'paused' && (
                            <button className="btn btn-primary" onClick={handleResume}><Play size={16} /> Resume</button>
                        )}
                        {(batch.status === 'running' || batch.status === 'paused') && (
                            <button className="btn btn-danger" onClick={handleCancel}><XCircle size={16} /> Cancel</button>
                        )}
                        {batch.completed > 0 && (
                            <button className="btn btn-success" onClick={handleExport}><Download size={16} /> Export ZIP</button>
                        )}
                    </div>
                </div>
            </div>

            {/* Stats */}
            <div className="stats-grid">
                <div className="stat-card" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <ProgressRing progress={progress} size={72} strokeWidth={5} />
                    <div>
                        <div className="stat-label">Overall Progress</div>
                        <div className="stat-value accent">{Math.round(progress)}%</div>
                    </div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Total Jobs</div>
                    <div className="stat-value">{batch.totalJobs}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Completed</div>
                    <div className="stat-value success">{batch.completed}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Failed</div>
                    <div className="stat-value danger">{batch.failed}</div>
                </div>
            </div>

            {/* Progress Bar */}
            <div className="card mb-4">
                <div className="flex justify-between items-center" style={{ marginBottom: '10px' }}>
                    <span className="text-muted" style={{ fontSize: '13px' }}>
                        {batch.completed + batch.failed} / {batch.totalJobs} jobs processed
                    </span>
                    <span className="text-accent" style={{ fontSize: '13px', fontWeight: 600 }}>{Math.round(progress)}%</span>
                </div>
                <div className="progress-bar-outer">
                    <div
                        className={`progress-bar-inner ${batch.status === 'completed' ? 'success' : ''}`}
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </div>

            {/* Jobs Grid */}
            <div className="card">
                <div className="card-header">
                    <span className="card-title">Jobs ({jobs.length})</span>
                </div>
                <div className="job-grid">
                    {jobs.map((job: Job) => (
                        <div key={job.id} className="job-card">
                            <div className="job-card-header">
                                <span className="job-id">{job.id.slice(0, 8)}</span>
                                <span className={`badge badge-${job.status}`}>{job.status}</span>
                            </div>
                            <p className="job-prompt">{job.prompt}</p>
                            {job.status === 'active' && (
                                <div className="progress-bar-outer" style={{ marginBottom: '8px' }}>
                                    <div className="progress-bar-inner" style={{ width: `${job.progress}%` }} />
                                </div>
                            )}
                            <div className="job-meta">
                                <span>{job.resolution}</span>
                                <span>{job.aspectRatio}</span>
                                <span>{job.duration}s</span>
                                {job.retries > 0 && <span>↻ {job.retries}</span>}
                            </div>
                            {job.error && (
                                <p className="text-danger mt-2" style={{ fontSize: '11px' }}>{job.error}</p>
                            )}
                            {job.status === 'failed' && (
                                <button className="btn btn-secondary btn-sm mt-2" onClick={() => handleRetryJob(job.id)}>
                                    <RotateCcw size={12} /> Retry
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
