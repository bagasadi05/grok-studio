import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ipc } from '../api/ipcClient';
import { ArrowLeft, Download, FileDown, ExternalLink } from 'lucide-react';

export function GalleryPage() {
    const { batchId } = useParams<{ batchId: string }>();
    const navigate = useNavigate();
    const [jobs, setJobs] = useState<any[]>([]);

    useEffect(() => {
        if (batchId) {
            ipc.listJobs(batchId).then(data => {
                if (data) setJobs(data.filter((j: any) => j.status === 'succeeded' && j.videoUrl));
            });
        }
    }, [batchId]);

    return (
        <div>
            <div className="page-header">
                <button className="btn btn-secondary btn-sm mb-4" onClick={() => navigate(-1)}>
                    <ArrowLeft size={14} /> Back
                </button>
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="page-title">Gallery</h1>
                        <p className="page-subtitle">{jobs.length} completed videos</p>
                    </div>
                    <div className="flex gap-2">
                        <button className="btn btn-secondary" onClick={() => ipc.exportCSV(batchId!)}>
                            <FileDown size={16} /> Export CSV
                        </button>
                        <button className="btn btn-success" onClick={() => ipc.bulkDownload(batchId!)}>
                            <Download size={16} /> Download All
                        </button>
                    </div>
                </div>
            </div>

            {jobs.length === 0 ? (
                <div className="empty-state">
                    <h3>No completed videos</h3>
                    <p>Videos will appear here once generation succeeds.</p>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                    {jobs.map((job: any) => (
                        <div key={job.id} className="card">
                            <div style={{
                                height: '160px',
                                background: 'linear-gradient(135deg, var(--bg-tertiary), var(--bg-secondary))',
                                borderRadius: 'var(--radius-sm)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '12px',
                                position: 'relative',
                                overflow: 'hidden',
                            }}>
                                {job.videoUrl && (
                                    <video
                                        src={job.videoUrl}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        muted
                                        onMouseEnter={e => (e.target as HTMLVideoElement).play()}
                                        onMouseLeave={e => { (e.target as HTMLVideoElement).pause(); (e.target as HTMLVideoElement).currentTime = 0; }}
                                    />
                                )}
                            </div>
                            <p style={{ fontSize: '13px', marginBottom: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {job.prompt}
                            </p>
                            <div className="flex justify-between items-center">
                                <span className="text-muted" style={{ fontSize: '11px' }}>{job.id.slice(0, 8)}</span>
                                <a href={job.videoUrl} target="_blank" rel="noopener noreferrer"
                                    className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }}>
                                    <ExternalLink size={12} /> Open
                                </a>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
