import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ipc } from '../api/ipcClient';
import { Pause, Play, XCircle, Download, FileDown, ArrowLeft, RefreshCw, Eye } from 'lucide-react';

export function BatchMonitorPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [batch, setBatch] = useState<any>(null);
    const [jobs, setJobs] = useState<any[]>([]);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');

    const fetchBatch = async () => {
        if (!id) return;
        const data = await ipc.getBatch(id);
        if (data) {
            setBatch(data);
            setJobs(data.jobs || []);
        }
    };

    useEffect(() => { fetchBatch(); }, [id]);

    // Live updates via IPC
    useEffect(() => {
        const cleanups = [
            ipc.onBatchProgress((data: any) => {
                if (data.batchRunId === id) {
                    setBatch((prev: any) => prev ? { ...prev, ...data.counters, status: data.status } : prev);
                }
            }),
            ipc.onJobUpdate((data: any) => {
                setJobs(prev => prev.map(j => j.id === data.jobId
                    ? { ...j, status: data.status, videoUrl: data.videoUrl, error: data.error, progress: data.progress }
                    : j
                ));
            }),
            ipc.onBatchStatus((data: any) => {
                if (data.batchRunId === id) {
                    setBatch((prev: any) => prev ? { ...prev, status: data.status } : prev);
                }
            }),
        ];
        return () => cleanups.forEach(fn => fn());
    }, [id]);

    if (!batch) return <div className="empty-state"><p>Loading...</p></div>;

    const total = batch.total || 0;
    const progress = total > 0 ? ((batch.succeeded + batch.failed + batch.canceled) / total) * 100 : 0;

    const filteredJobs = jobs
        .filter(j => filter === 'all' || j.status === filter)
        .filter(j => !search || j.prompt?.toLowerCase().includes(search.toLowerCase()));

    return (
        <div>
            <div className="page-header">
                <button className="btn btn-secondary btn-sm mb-4" onClick={() => navigate(-1)}>
                    <ArrowLeft size={14} /> Back
                </button>
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="page-title">Batch Monitor</h1>
                        <p className="page-subtitle">
                            <span className={`badge badge-${batch.status}`}>{batch.status}</span>
                            {' · '}{new Date(batch.createdAt).toLocaleString()}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        {batch.status === 'running' && (
                            <button className="btn btn-secondary" onClick={() => ipc.pauseBatch(id!).then(fetchBatch)}>
                                <Pause size={16} /> Pause
                            </button>
                        )}
                        {batch.status === 'paused' && (
                            <button className="btn btn-primary" onClick={() => ipc.resumeBatch(id!).then(fetchBatch)}>
                                <Play size={16} /> Resume
                            </button>
                        )}
                        {(batch.status === 'running' || batch.status === 'paused') && (
                            <button className="btn btn-danger" onClick={() => { if (confirm('Cancel?')) ipc.cancelBatch(id!).then(fetchBatch); }}>
                                <XCircle size={16} /> Cancel
                            </button>
                        )}
                        <button className="btn btn-secondary" onClick={() => ipc.exportCSV(id!)}>
                            <FileDown size={16} /> CSV
                        </button>
                        <button className="btn btn-success" onClick={() => ipc.bulkDownload(id!)}>
                            <Download size={16} /> Download All
                        </button>
                        {batch.succeeded > 0 && (
                            <button className="btn btn-secondary" onClick={() => navigate(`/gallery/${id}`)}>
                                <Eye size={16} /> Gallery
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Counters */}
            <div className="stats-grid">
                <div className="stat-card"><div className="stat-label">Total</div><div className="stat-value">{total}</div></div>
                <div className="stat-card"><div className="stat-label">Queued</div><div className="stat-value" style={{ color: 'var(--info)' }}>{batch.queued || 0}</div></div>
                <div className="stat-card"><div className="stat-label">Running</div><div className="stat-value warning">{batch.running || 0}</div></div>
                <div className="stat-card"><div className="stat-label">Succeeded</div><div className="stat-value success">{batch.succeeded || 0}</div></div>
                <div className="stat-card"><div className="stat-label">Failed</div><div className="stat-value danger">{batch.failed || 0}</div></div>
                <div className="stat-card"><div className="stat-label">Canceled</div><div className="stat-value" style={{ color: 'var(--text-muted)' }}>{batch.canceled || 0}</div></div>
            </div>

            {/* Progress Bar */}
            <div className="card mb-4">
                <div className="flex justify-between items-center" style={{ marginBottom: '8px' }}>
                    <span className="text-muted" style={{ fontSize: '13px' }}>
                        {batch.succeeded + batch.failed + batch.canceled} / {total} processed
                    </span>
                    <span className="text-accent" style={{ fontSize: '13px', fontWeight: 600 }}>{Math.round(progress)}%</span>
                </div>
                <div className="progress-bar-outer">
                    <div className={`progress-bar-inner ${batch.status === 'completed' ? 'success' : ''}`} style={{ width: `${progress}%` }} />
                </div>
            </div>

            {/* Filters */}
            <div className="flex gap-2 mb-4 items-center">
                <div className="option-grid">
                    {['all', 'queued', 'running', 'succeeded', 'failed', 'canceled'].map(f => (
                        <button key={f} className={`option-chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
                            {f} {f !== 'all' ? `(${jobs.filter(j => j.status === f).length})` : ''}
                        </button>
                    ))}
                </div>
                <input className="form-input" style={{ maxWidth: '200px' }} placeholder="Search prompts..."
                    value={search} onChange={e => setSearch(e.target.value)} />
                <button className="btn-icon" onClick={fetchBatch}><RefreshCw size={14} /></button>
            </div>

            {/* Job Table */}
            <div className="table-container">
                <table>
                    <thead>
                        <tr><th>ID</th><th>Prompt</th><th>Status</th><th>Progress</th><th>Attempts</th><th>Error</th></tr>
                    </thead>
                    <tbody>
                        {filteredJobs.slice(0, 200).map(job => (
                            <tr key={job.id}>
                                <td className="job-id">{job.id.slice(0, 8)}</td>
                                <td style={{ maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.prompt}</td>
                                <td><span className={`badge badge-${job.status}`}>{job.status}</span></td>
                                <td>
                                    {job.status === 'running' ? (
                                        <div className="progress-bar-outer" style={{ width: '80px' }}>
                                            <div className="progress-bar-inner" style={{ width: `${job.progress}%` }} />
                                        </div>
                                    ) : job.status === 'succeeded' ? '100%' : '—'}
                                </td>
                                <td>{job.attempts}/{job.maxAttempts || 3}</td>
                                <td className="text-danger" style={{ fontSize: '11px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {job.error || ''}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
