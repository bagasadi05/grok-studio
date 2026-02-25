import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { ipc } from '../api/ipcClient';
import { Plus, FolderOpen, Video, Image, Zap } from 'lucide-react';

export function DashboardPage() {
    const { projects, accounts, refreshProjects, addToast } = useStore();
    const navigate = useNavigate();
    const [showNewProject, setShowNewProject] = useState(false);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectMode, setNewProjectMode] = useState('text-to-video');

    const handleCreateProject = async () => {
        if (!newProjectName.trim()) return;
        try {
            const project = await ipc.createProject({ name: newProjectName, mode: newProjectMode });
            addToast('Project created', 'success');
            setShowNewProject(false);
            setNewProjectName('');
            refreshProjects();
            if (project) navigate(`/project/${project.id}`);
        } catch (err: any) {
            addToast(`Failed: ${err.message}`, 'error');
        }
    };

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Dashboard</h1>
                    <p className="page-subtitle">Projects & recent batch runs</p>
                </div>
                <button className="btn btn-primary" onClick={() => setShowNewProject(true)}>
                    <Plus size={16} /> New Project
                </button>
            </div>

            {/* Stats */}
            <div className="stats-grid">
                <div className="stat-card">
                    <div className="stat-label">Projects</div>
                    <div className="stat-value accent">{projects.length}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Connected Accounts</div>
                    <div className="stat-value success">{accounts.filter((a: any) => a.status === 'connected').length}</div>
                </div>
                <div className="stat-card">
                    <div className="stat-label">Total Batches</div>
                    <div className="stat-value warning">{projects.reduce((s: number, p: any) => s + (p.batchCount || 0), 0)}</div>
                </div>
            </div>

            {/* Projects */}
            {projects.length === 0 ? (
                <div className="empty-state">
                    <Video />
                    <h3>No projects yet</h3>
                    <p>Create a project, add your dataset, pick a preset, and generate videos at scale.</p>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
                    {projects.map((p: any) => (
                        <div key={p.id} className="card" style={{ cursor: 'pointer' }} onClick={() => navigate(`/project/${p.id}`)}>
                            <div className="flex items-center gap-3" style={{ marginBottom: '12px' }}>
                                {p.mode === 'image-to-video' ? <Image size={20} className="text-accent" /> : <Video size={20} className="text-accent" />}
                                <h3 style={{ fontSize: '16px', fontWeight: 700 }}>{p.name}</h3>
                            </div>
                            <div className="flex gap-4" style={{ fontSize: '13px' }}>
                                <span className="text-muted">{p.datasetCount || 0} items</span>
                                <span className="text-muted">{p.batchCount || 0} batches</span>
                                <span className="badge badge-active">{p.mode}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* New Project Modal */}
            {showNewProject && (
                <div className="modal-overlay" onClick={() => setShowNewProject(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <span className="modal-title">New Project</span>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Project Name</label>
                            <input className="form-input" placeholder="My Video Campaign" value={newProjectName}
                                onChange={e => setNewProjectName(e.target.value)} autoFocus />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Mode</label>
                            <div className="option-grid">
                                <button className={`option-chip ${newProjectMode === 'text-to-video' ? 'active' : ''}`}
                                    onClick={() => setNewProjectMode('text-to-video')}>
                                    <Video size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px' }} /> Text to Video
                                </button>
                                <button className={`option-chip ${newProjectMode === 'image-to-video' ? 'active' : ''}`}
                                    onClick={() => setNewProjectMode('image-to-video')}>
                                    <Image size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px' }} /> Image to Video
                                </button>
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowNewProject(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handleCreateProject}>
                                <Zap size={14} /> Create
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
