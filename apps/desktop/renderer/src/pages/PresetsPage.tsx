import { useState } from 'react';
import { useStore } from '../store';
import { ipc } from '../api/ipcClient';
import { Plus, Edit, Save, X, Layers } from 'lucide-react';

export function PresetsPage() {
    const { presets, refreshPresets, addToast } = useStore();
    const [showModal, setShowModal] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState({ name: '', template: '', description: '' });

    const openNew = () => {
        setEditId(null);
        setForm({ name: '', template: '', description: '' });
        setShowModal(true);
    };

    const openEdit = (preset: any) => {
        setEditId(preset.id);
        setForm({ name: preset.name, template: preset.template, description: preset.description || '' });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!form.name || !form.template) { addToast('Name and template required', 'error'); return; }
        try {
            if (editId) {
                await ipc.updatePreset(editId, form);
            } else {
                await ipc.createPreset(form);
            }
            setShowModal(false);
            refreshPresets();
            addToast('Preset saved', 'success');
        } catch (err: any) {
            addToast(`Error: ${err.message}`, 'error');
        }
    };

    // Extract variables from template
    const getVars = (template: string) => {
        const matches = template.match(/\{\{(\w+)\}\}/g) || [];
        return [...new Set(matches.map(m => m.replace(/[{}]/g, '')))];
    };

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Presets</h1>
                    <p className="page-subtitle">Prompt templates with {'{{variable}}'} placeholders</p>
                </div>
                <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> New Preset</button>
            </div>

            {presets.length === 0 ? (
                <div className="empty-state"><Layers /><h3>No presets</h3></div>
            ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                    {presets.map((p: any) => (
                        <div key={p.id} className="card" style={{ cursor: 'pointer' }} onClick={() => openEdit(p)}>
                            <div className="flex justify-between items-center">
                                <div style={{ flex: 1 }}>
                                    <div className="flex items-center gap-2 mb-2">
                                        <h3 style={{ fontSize: '15px', fontWeight: 700 }}>{p.name}</h3>
                                        {p.isDefault && <span className="badge badge-active">⭐ Default</span>}
                                    </div>
                                    <p className="text-muted" style={{ fontSize: '13px', maxWidth: '600px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.template}
                                    </p>
                                    <div className="flex gap-2 mt-2">
                                        {getVars(p.template).map(v => (
                                            <span key={v} className="badge" style={{ background: 'rgba(108,92,231,0.15)', color: 'var(--accent)', fontFamily: 'monospace', fontSize: '11px' }}>
                                                {`{{${v}}}`}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <button className="btn-icon" onClick={e => { e.stopPropagation(); openEdit(p); }}><Edit size={14} /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                        <div className="modal-header">
                            <span className="modal-title">{editId ? 'Edit Preset' : 'New Preset'}</span>
                            <button className="btn-icon" onClick={() => setShowModal(false)}><X size={16} /></button>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Name</label>
                            <input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. UGC Testimonial" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Template</label>
                            <textarea className="form-textarea" rows={5} value={form.template}
                                onChange={e => setForm({ ...form, template: e.target.value })}
                                placeholder="A person talking about {{text}}. Duration: {{duration}} seconds." />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Description</label>
                            <input className="form-input" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Optional description" />
                        </div>
                        {form.template && (
                            <div className="flex gap-2 mb-4">
                                {getVars(form.template).map(v => (
                                    <span key={v} className="badge" style={{ background: 'rgba(0,214,143,0.15)', color: 'var(--success)', fontFamily: 'monospace' }}>
                                        {`{{${v}}}`}
                                    </span>
                                ))}
                            </div>
                        )}
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handleSave}><Save size={14} /> Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
