import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { ipc } from '../api/ipcClient';
import { Save, FolderOpen, Monitor, HardDrive, Cpu } from 'lucide-react';

export function SettingsPage() {
    const { settings, refreshSettings, addToast } = useStore();
    const [form, setForm] = useState<Record<string, string>>({
        outputFolder: '',
        maxRetries: '3',
        concurrentWorkers: '10',
        defaultResolution: '720p',
        defaultAspectRatio: '16:9',
        defaultDuration: '5',
    });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setForm(prev => ({ ...prev, ...settings }));
    }, [settings]);

    const handleSave = async () => {
        setSaving(true);
        try {
            await ipc.updateSettings(form);
            addToast('Settings saved', 'success');
            refreshSettings();
        } catch (err: any) {
            addToast(`Failed: ${err.message}`, 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleSelectFolder = async () => {
        const folder = await ipc.selectFolder();
        if (folder) setForm(prev => ({ ...prev, outputFolder: folder }));
    };

    const update = (key: string, val: string) => setForm(prev => ({ ...prev, [key]: val }));

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Settings</h1>
                    <p className="page-subtitle">Configure defaults and system preferences</p>
                </div>
                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                    <Save size={16} /> {saving ? 'Saving...' : 'Save Settings'}
                </button>
            </div>

            {/* System Status */}
            <div className="card mb-4">
                <div className="card-title mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Monitor size={18} /> System Status
                </div>
                <div className="stats-grid" style={{ margin: 0 }}>
                    <div className="stat-card">
                        <div className="stat-label">Backend</div>
                        <div className="stat-value success" style={{ fontSize: '18px' }}>● Online</div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-label">Queue</div>
                        <div className="stat-value" style={{ fontSize: '18px', color: settings._queueBackend === 'redis' ? 'var(--success)' : 'var(--warning)' }}>
                            {settings._queueBackend === 'redis' ? '● Redis' : '○ SQLite'}
                        </div>
                    </div>
                </div>
            </div>

            {/* Output Folder */}
            <div className="card mb-4">
                <div className="card-title mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FolderOpen size={18} /> Output
                </div>
                <div className="form-group">
                    <label className="form-label">Export Folder</label>
                    <div className="flex gap-2">
                        <input className="form-input" value={form.outputFolder} onChange={e => update('outputFolder', e.target.value)}
                            placeholder="Select folder..." style={{ flex: 1 }} />
                        <button className="btn btn-secondary" onClick={handleSelectFolder}>
                            <FolderOpen size={14} /> Browse
                        </button>
                    </div>
                </div>
            </div>

            {/* Default Video Settings */}
            <div className="card mb-4">
                <div className="card-title mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <HardDrive size={18} /> Default Video Settings
                </div>
                <div className="form-group">
                    <label className="form-label">Resolution</label>
                    <div className="option-grid">
                        {['480p', '720p', '1080p'].map(r => (
                            <button key={r} className={`option-chip ${form.defaultResolution === r ? 'active' : ''}`} onClick={() => update('defaultResolution', r)}>{r}</button>
                        ))}
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label">Aspect Ratio</label>
                    <div className="option-grid">
                        {['16:9', '9:16', '1:1', '4:3'].map(r => (
                            <button key={r} className={`option-chip ${form.defaultAspectRatio === r ? 'active' : ''}`} onClick={() => update('defaultAspectRatio', r)}>{r}</button>
                        ))}
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label">Duration</label>
                    <div className="option-grid">
                        {[3, 5, 10, 12, 15, 20].map(d => (
                            <button key={d} className={`option-chip ${form.defaultDuration === String(d) ? 'active' : ''}`} onClick={() => update('defaultDuration', String(d))}>{d}s</button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Worker Settings */}
            <div className="card mb-4">
                <div className="card-title mb-4" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Cpu size={18} /> Worker Settings
                </div>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Max Retries Per Job</label>
                        <input className="form-input" type="number" min={0} max={10} value={form.maxRetries} onChange={e => update('maxRetries', e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Concurrent Workers</label>
                        <input className="form-input" type="number" min={1} max={50} value={form.concurrentWorkers} onChange={e => update('concurrentWorkers', e.target.value)} />
                    </div>
                </div>
            </div>

            {/* Docker Info */}
            <div className="card" style={{ borderColor: settings._queueBackend === 'redis' ? 'rgba(0,214,143,0.3)' : 'rgba(255,170,0,0.3)' }}>
                <div className="card-title mb-2">
                    {settings._queueBackend === 'redis' ? '✅ Redis Connected' : '⚠️ Using SQLite Queue Fallback'}
                </div>
                <p className="text-muted" style={{ fontSize: '13px', lineHeight: 1.6 }}>
                    {settings._queueBackend === 'redis'
                        ? 'Redis is running. Job queue is persistent across restarts.'
                        : 'Redis is not available. Jobs use SQLite-backed queue. To enable Redis:'}
                </p>
                {settings._queueBackend !== 'redis' && (
                    <pre style={{ marginTop: '12px', padding: '12px', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', fontFamily: 'monospace', fontSize: '12px', color: 'var(--accent)' }}>
                        docker compose up -d
                    </pre>
                )}
            </div>
        </div>
    );
}
