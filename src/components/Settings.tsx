import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { RESOLUTIONS, ASPECT_RATIOS, DURATIONS, Resolution, AspectRatio, Duration } from '../types';
import { Save, RefreshCw, HardDrive, Monitor, Clock } from 'lucide-react';

export function Settings() {
    const [settings, setSettings] = useState<Record<string, string>>({
        defaultResolution: '720p',
        defaultAspectRatio: '16:9',
        defaultDuration: '5',
        maxRetries: '3',
        concurrentWorkers: '10',
        autoExportZip: 'false',
    });
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [health, setHealth] = useState<any>(null);

    useEffect(() => {
        api.getSettings().then(data => {
            if (Object.keys(data).length > 0) setSettings(prev => ({ ...prev, ...data }));
        }).catch(console.error);

        api.health().then(setHealth).catch(console.error);
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            await api.updateSettings(settings);
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        } catch (err) {
            console.error('Failed to save settings:', err);
        } finally {
            setSaving(false);
        }
    };

    const update = (key: string, value: string) => setSettings(prev => ({ ...prev, [key]: value }));

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Settings</h1>
                    <p className="page-subtitle">Configure default values and system preferences</p>
                </div>
                <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                    <Save size={16} /> {saving ? 'Saving...' : saved ? '✓ Saved!' : 'Save Settings'}
                </button>
            </div>

            {/* System Status */}
            {health && (
                <div className="card mb-4">
                    <div className="card-title" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Monitor size={18} /> System Status
                    </div>
                    <div className="stats-grid" style={{ marginBottom: 0 }}>
                        <div className="stat-card">
                            <div className="stat-label">Backend</div>
                            <div className="stat-value success" style={{ fontSize: '20px' }}>{health.status === 'ok' ? '● Online' : '○ Offline'}</div>
                        </div>
                        <div className="stat-card">
                            <div className="stat-label">Queue Backend</div>
                            <div className="stat-value" style={{ fontSize: '20px', color: health.queue === 'redis' ? 'var(--success)' : 'var(--warning)' }}>
                                {health.queue === 'redis' ? '● Redis' : '○ In-Memory'}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Default Video Settings */}
            <div className="card mb-4">
                <div className="card-title" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <HardDrive size={18} /> Default Video Settings
                </div>
                <div className="form-group">
                    <label className="form-label">Default Resolution</label>
                    <div className="option-grid">
                        {RESOLUTIONS.map(r => (
                            <button
                                key={r}
                                className={`option-chip ${settings.defaultResolution === r ? 'active' : ''}`}
                                onClick={() => update('defaultResolution', r)}
                            >
                                {r}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label">Default Aspect Ratio</label>
                    <div className="option-grid">
                        {ASPECT_RATIOS.map(ar => (
                            <button
                                key={ar}
                                className={`option-chip ${settings.defaultAspectRatio === ar ? 'active' : ''}`}
                                onClick={() => update('defaultAspectRatio', ar)}
                            >
                                {ar}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label">Default Duration</label>
                    <div className="option-grid">
                        {DURATIONS.map(d => (
                            <button
                                key={d}
                                className={`option-chip ${settings.defaultDuration === String(d) ? 'active' : ''}`}
                                onClick={() => update('defaultDuration', String(d))}
                            >
                                {d}s
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Worker Settings */}
            <div className="card mb-4">
                <div className="card-title" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={18} /> Worker Settings
                </div>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Max Retries Per Job</label>
                        <input
                            className="form-input"
                            type="number"
                            min={0}
                            max={10}
                            value={settings.maxRetries}
                            onChange={e => update('maxRetries', e.target.value)}
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Concurrent Workers</label>
                        <input
                            className="form-input"
                            type="number"
                            min={1}
                            max={50}
                            value={settings.concurrentWorkers}
                            onChange={e => update('concurrentWorkers', e.target.value)}
                        />
                    </div>
                </div>
                <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                            type="checkbox"
                            checked={settings.autoExportZip === 'true'}
                            onChange={e => update('autoExportZip', String(e.target.checked))}
                            style={{ width: '16px', height: '16px', accentColor: 'var(--accent)' }}
                        />
                        Auto-export ZIP when batch completes
                    </label>
                </div>
            </div>

            {/* Docker Info */}
            <div className="card" style={{ borderColor: health?.queue === 'redis' ? 'rgba(0,214,143,0.3)' : 'rgba(255,170,0,0.3)' }}>
                <div className="card-title" style={{ marginBottom: '12px' }}>
                    {health?.queue === 'redis' ? '✅ Redis Connected' : '⚠️ Using In-Memory Queue'}
                </div>
                <p className="text-muted" style={{ fontSize: '13px', lineHeight: 1.6 }}>
                    {health?.queue === 'redis'
                        ? 'Redis is running. Job queue is persistent across restarts.'
                        : 'Redis is not available. Jobs use an in-memory queue that resets on restart. To enable Redis, run:'}
                </p>
                {health?.queue !== 'redis' && (
                    <pre style={{
                        marginTop: '12px',
                        padding: '12px',
                        background: 'var(--bg-primary)',
                        borderRadius: 'var(--radius-sm)',
                        fontFamily: 'monospace',
                        fontSize: '12px',
                        color: 'var(--accent)',
                    }}>
                        docker compose up -d
                    </pre>
                )}
            </div>
        </div>
    );
}
