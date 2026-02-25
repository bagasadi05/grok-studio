import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { ipc } from '../api/ipcClient';
import { Plus, Upload, FileText, Image, Zap, Trash2 } from 'lucide-react';

export function ProjectDetailPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { presets, addToast } = useStore();
    const [project, setProject] = useState<any>(null);
    const [dataset, setDataset] = useState<any[]>([]);
    const [pasteText, setPasteText] = useState('');
    const [showPaste, setShowPaste] = useState(false);
    const [selectedPresetId, setSelectedPresetId] = useState('');
    const [resolution, setResolution] = useState('720p');
    const [aspectRatio, setAspectRatio] = useState('16:9');
    const [duration, setDuration] = useState(5);
    const [launching, setLaunching] = useState(false);

    const fetchProject = async () => {
        if (!id) return;
        const data = await ipc.getProject(id);
        if (data) {
            setProject(data);
            setDataset(data.datasetItems || []);
        }
    };

    useEffect(() => { fetchProject(); }, [id]);

    const handlePasteSubmit = async () => {
        if (!id || !pasteText.trim()) return;
        const lines = pasteText.split('\n').filter(l => l.trim());
        await ipc.pasteText(id, lines);
        setPasteText('');
        setShowPaste(false);
        addToast(`Added ${lines.length} items`, 'success');
        fetchProject();
    };

    const handleImportCSV = async () => {
        if (!id) return;
        const result = await ipc.importCSV(id);
        if (result && result.length > 0) {
            addToast(`Imported ${result.length} items from CSV`, 'success');
            fetchProject();
        }
    };

    const handleImportImages = async () => {
        if (!id) return;
        const result = await ipc.importImages(id);
        if (result && result.length > 0) {
            addToast(`Imported ${result.length} images`, 'success');
            fetchProject();
        }
    };

    const handleLaunchBatch = async () => {
        if (!id || !selectedPresetId) {
            addToast('Select a preset first', 'error');
            return;
        }
        if (dataset.length === 0) {
            addToast('Add dataset items first', 'error');
            return;
        }
        setLaunching(true);
        try {
            const batch = await ipc.startBatch(id, selectedPresetId, { resolution, aspectRatio, duration });
            addToast(`Batch launched: ${dataset.length} jobs`, 'success');
            if (batch) navigate(`/batch/${batch.id}`);
        } catch (err: any) {
            addToast(`Failed: ${err.message}`, 'error');
        } finally {
            setLaunching(false);
        }
    };

    if (!project) return <div className="empty-state"><p>Loading...</p></div>;

    const RESOLUTIONS = ['480p', '720p', '1080p'];
    const RATIOS = ['16:9', '9:16', '1:1', '4:3'];
    const DURATIONS = [3, 5, 10, 12, 15, 20];

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">{project.name}</h1>
                <p className="page-subtitle">{project.mode} · {dataset.length} dataset items</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '24px' }}>
                {/* Dataset */}
                <div>
                    <div className="card">
                        <div className="card-header">
                            <span className="card-title">Dataset ({dataset.length} items)</span>
                            <div className="flex gap-2">
                                <button className="btn btn-secondary btn-sm" onClick={() => setShowPaste(true)}>
                                    <FileText size={14} /> Paste Text
                                </button>
                                <button className="btn btn-secondary btn-sm" onClick={handleImportCSV}>
                                    <Upload size={14} /> Import CSV
                                </button>
                                {project.mode === 'image-to-video' && (
                                    <button className="btn btn-secondary btn-sm" onClick={handleImportImages}>
                                        <Image size={14} /> Import Images
                                    </button>
                                )}
                            </div>
                        </div>
                        {dataset.length === 0 ? (
                            <div className="empty-state" style={{ padding: '40px' }}>
                                <h3>No data yet</h3>
                                <p>Paste text, import a CSV, or add images to build your dataset.</p>
                            </div>
                        ) : (
                            <div className="table-container">
                                <table>
                                    <thead><tr><th>#</th><th>Content</th><th>Type</th></tr></thead>
                                    <tbody>
                                        {dataset.slice(0, 100).map((item: any, i: number) => (
                                            <tr key={item.id}>
                                                <td className="text-muted">{i + 1}</td>
                                                <td style={{ maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {item.text || item.imagePath}
                                                </td>
                                                <td><span className="badge badge-active">{item.type}</span></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {dataset.length > 100 && (
                                    <p className="text-muted" style={{ padding: '12px', fontSize: '12px' }}>
                                        Showing first 100 of {dataset.length} items
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Recent Batches */}
                    {project.batchRuns && project.batchRuns.length > 0 && (
                        <div className="card mt-4">
                            <div className="card-title" style={{ marginBottom: '12px' }}>Recent Batches</div>
                            {project.batchRuns.map((b: any) => (
                                <div key={b.id} className="batch-card" style={{ marginBottom: '8px', cursor: 'pointer' }}
                                    onClick={() => navigate(`/batch/${b.id}`)}>
                                    <div>
                                        <span className={`badge badge-${b.status}`}>{b.status}</span>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '13px' }}>
                                            {b.total} jobs · {b.succeeded} ✓ · {b.failed} ✗
                                        </div>
                                        <div className="text-muted" style={{ fontSize: '11px' }}>{new Date(b.createdAt).toLocaleString()}</div>
                                    </div>
                                    <div></div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Launch Panel */}
                <div>
                    <div className="card mb-4">
                        <div className="card-title" style={{ marginBottom: '16px' }}>🚀 Generate Videos</div>
                        <div className="form-group">
                            <label className="form-label">Preset</label>
                            <select className="form-select" value={selectedPresetId} onChange={e => setSelectedPresetId(e.target.value)}>
                                <option value="">Select preset...</option>
                                {presets.map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.isDefault ? ' ⭐' : ''}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Resolution</label>
                            <div className="option-grid">
                                {RESOLUTIONS.map(r => (
                                    <button key={r} className={`option-chip ${resolution === r ? 'active' : ''}`} onClick={() => setResolution(r)}>{r}</button>
                                ))}
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Aspect Ratio</label>
                            <div className="option-grid">
                                {RATIOS.map(r => (
                                    <button key={r} className={`option-chip ${aspectRatio === r ? 'active' : ''}`} onClick={() => setAspectRatio(r)}>{r}</button>
                                ))}
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Duration (seconds)</label>
                            <div className="option-grid">
                                {DURATIONS.map(d => (
                                    <button key={d} className={`option-chip ${duration === d ? 'active' : ''}`} onClick={() => setDuration(d)}>{d}s</button>
                                ))}
                            </div>
                        </div>
                        <button className="btn btn-primary w-full" onClick={handleLaunchBatch}
                            disabled={launching || !selectedPresetId || dataset.length === 0}>
                            <Zap size={16} /> {launching ? 'Launching...' : `Generate ${dataset.length} Videos`}
                        </button>
                    </div>
                </div>
            </div>

            {/* Paste Modal */}
            {showPaste && (
                <div className="modal-overlay" onClick={() => setShowPaste(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <span className="modal-title">Paste Text Data</span>
                        </div>
                        <div className="form-group">
                            <label className="form-label">One prompt per line</label>
                            <textarea className="form-textarea" rows={10} value={pasteText} onChange={e => setPasteText(e.target.value)}
                                placeholder="A cinematic mountain sunrise&#10;Product showcase in studio&#10;Trendy outfit transition..." />
                        </div>
                        <p className="text-muted" style={{ fontSize: '12px' }}>
                            {pasteText.split('\n').filter(l => l.trim()).length} lines · duplicates auto-removed
                        </p>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowPaste(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handlePasteSubmit}>
                                <Plus size={14} /> Add Items
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
