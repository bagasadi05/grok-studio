import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Preset, VideoMode, RESOLUTIONS, ASPECT_RATIOS, DURATIONS, Resolution, AspectRatio, Duration } from '../types';
import { Plus, Trash2, Edit, Save, X, Layers, Copy } from 'lucide-react';

export function PresetEditor() {
    const [presets, setPresets] = useState<Preset[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState<any>({
        name: '', mode: 'text-to-video', prompt: '', resolution: '720p',
        aspectRatio: '16:9', duration: 5, variables: [],
    });
    const [editId, setEditId] = useState<string | null>(null);
    const [newVarName, setNewVarName] = useState('');

    const fetchPresets = async () => {
        const data = await api.getPresets();
        setPresets(data);
    };

    useEffect(() => { fetchPresets(); }, []);

    const openNew = () => {
        setEditId(null);
        setForm({ name: '', mode: 'text-to-video', prompt: '', resolution: '720p', aspectRatio: '16:9', duration: 5, variables: [] });
        setShowModal(true);
    };

    const openEdit = (p: Preset) => {
        setEditId(p.id);
        setForm({ ...p, variables: JSON.parse(p.variables || '[]') });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!form.name || !form.prompt) return;
        if (editId) {
            await api.updatePreset(editId, form);
        } else {
            await api.createPreset(form);
        }
        setShowModal(false);
        fetchPresets();
    };

    const handleDelete = async (id: string) => {
        if (confirm('Delete this preset?')) {
            await api.deletePreset(id);
            fetchPresets();
        }
    };

    const addVariable = () => {
        if (!newVarName.trim()) return;
        setForm({
            ...form,
            variables: [...form.variables, { name: newVarName.trim(), values: [''] }],
        });
        setNewVarName('');
    };

    const updateVariableValues = (idx: number, valuesStr: string) => {
        const vars = [...form.variables];
        vars[idx] = { ...vars[idx], values: valuesStr.split(',').map((v: string) => v.trim()) };
        setForm({ ...form, variables: vars });
    };

    const removeVariable = (idx: number) => {
        setForm({ ...form, variables: form.variables.filter((_: any, i: number) => i !== idx) });
    };

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Presets</h1>
                    <p className="page-subtitle">Reusable templates with variables for batch generation</p>
                </div>
                <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> New Preset</button>
            </div>

            {presets.length === 0 ? (
                <div className="empty-state">
                    <Layers />
                    <h3>No presets yet</h3>
                    <p>Create reusable preset templates with {'{{variable}}'} placeholders</p>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                    {presets.map(p => (
                        <div key={p.id} className="card" style={{ cursor: 'pointer' }} onClick={() => openEdit(p)}>
                            <div className="flex justify-between items-center">
                                <div>
                                    <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '4px' }}>{p.name}</h3>
                                    <p className="text-muted" style={{ fontSize: '13px', maxWidth: '500px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.prompt}
                                    </p>
                                </div>
                                <div className="flex gap-2 items-center">
                                    <span className="badge badge-active">{p.mode}</span>
                                    <span className="job-meta"><span>{p.resolution}</span></span>
                                    <span className="job-meta"><span>{p.aspectRatio}</span></span>
                                    <span className="job-meta"><span>{p.duration}s</span></span>
                                    <button className="btn-icon" onClick={e => { e.stopPropagation(); openEdit(p); }}><Edit size={14} /></button>
                                    <button className="btn-icon" onClick={e => { e.stopPropagation(); handleDelete(p.id); }}><Trash2 size={14} /></button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px' }}>
                        <div className="modal-header">
                            <span className="modal-title">{editId ? 'Edit Preset' : 'New Preset'}</span>
                            <button className="btn-icon" onClick={() => setShowModal(false)}><X size={16} /></button>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Preset Name</label>
                            <input className="form-input" placeholder="e.g. Product Showcase" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Mode</label>
                            <div className="option-grid">
                                {(['text-to-video', 'image-to-video'] as VideoMode[]).map(m => (
                                    <button key={m} className={`option-chip ${form.mode === m ? 'active' : ''}`} onClick={() => setForm({ ...form, mode: m })}>
                                        {m}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Prompt Template</label>
                            <textarea className="form-textarea" rows={4} placeholder="A cinematic shot of {{subject}} in {{style}} style" value={form.prompt} onChange={e => setForm({ ...form, prompt: e.target.value })} />
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Resolution</label>
                                <select className="form-select" value={form.resolution} onChange={e => setForm({ ...form, resolution: e.target.value })}>
                                    {RESOLUTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Aspect Ratio</label>
                                <select className="form-select" value={form.aspectRatio} onChange={e => setForm({ ...form, aspectRatio: e.target.value })}>
                                    {ASPECT_RATIOS.map(a => <option key={a} value={a}>{a}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Duration</label>
                                <select className="form-select" value={form.duration} onChange={e => setForm({ ...form, duration: parseInt(e.target.value) })}>
                                    {DURATIONS.map(d => <option key={d} value={d}>{d}s</option>)}
                                </select>
                            </div>
                        </div>

                        {/* Template Variables */}
                        <div className="card" style={{ background: 'var(--bg-tertiary)', marginTop: '8px' }}>
                            <div className="card-title" style={{ marginBottom: '12px', fontSize: '14px' }}>Template Variables</div>
                            {form.variables.map((v: any, i: number) => (
                                <div key={i} className="flex gap-2 items-center mb-4">
                                    <span className="text-accent" style={{ fontFamily: 'monospace', fontSize: '13px', minWidth: '100px' }}>
                                        {'{{'}{v.name}{'}}'}
                                    </span>
                                    <input
                                        className="form-input"
                                        placeholder="Comma-separated values"
                                        value={v.values.join(', ')}
                                        onChange={e => updateVariableValues(i, e.target.value)}
                                        style={{ flex: 1 }}
                                    />
                                    <button className="btn-icon" onClick={() => removeVariable(i)}><Trash2 size={14} /></button>
                                </div>
                            ))}
                            <div className="form-inline">
                                <input className="form-input" placeholder="Variable name" value={newVarName} onChange={e => setNewVarName(e.target.value)} style={{ flex: 1 }} />
                                <button className="btn btn-secondary btn-sm" onClick={addVariable}><Plus size={14} /> Add</button>
                            </div>
                        </div>

                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handleSave}><Save size={14} /> Save Preset</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
