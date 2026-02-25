import { Job } from '../types';
import { RotateCcw } from 'lucide-react';

interface JobCardProps {
    job: Job;
    onRetry?: (jobId: string) => void;
}

export function JobCard({ job, onRetry }: JobCardProps) {
    return (
        <div className="job-card">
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
            {job.status === 'failed' && onRetry && (
                <button className="btn btn-secondary btn-sm mt-2" onClick={() => onRetry(job.id)}>
                    <RotateCcw size={12} /> Retry
                </button>
            )}
        </div>
    );
}
