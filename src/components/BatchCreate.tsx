import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useIPC } from '../hooks/useIPC';
import { RESOLUTIONS, ASPECT_RATIOS, DURATIONS, Resolution, AspectRatio, Duration, VideoMode, Preset } from '../types';
import { Zap, Image, Type, FolderOpen } from 'lucide-react';

export function BatchCreate() {
    const navigate = useNavigate();
    const { selectFolder } = useIPC();
    const [mode, setMode] = useState<VideoMode>('text-to-video');
    const [name, setName] = useState('');
    const [prompts, setPrompts] = useState('');
    const [imageUrls, setImageUrls] = useState('');
    const [resolution, setResolution] = useState<Resolution>('720p');
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
    const [duration, setDuration] = useState<Duration>(5);
    const [outputFolder, setOutputFolder] = useState('');
    const [presetId, setPresetId] = useState('');
    const [presets, setPresets] = useState<Preset[]>([]);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        api.getPresets().then(setPresets).catch(console.error);
    }, []);

    const handleSelectFolder = async () => {
        const folder = await selectFolder();
        if (folder) setOutputFolder(folder);
    };

    const handlePresetLoad = (presetIdValue: string) => {
        setPresetId(presetIdValue);
        const preset = presets.find(p => p.id === presetIdValue);
        if (preset) {
            setMode(preset.mode as VideoMode);
            setResolution(preset.resolution as Resolution);
            setAspectRatio(preset.aspectRatio as AspectRatio);
            setDuration(preset.duration as Duration);
            if (!prompts) setPrompts(preset.prompt);
        }
    };

    const applyTemplateVariables = (template: string, variables: Record<string, string[]>): string[] => {
        const keys = Object.keys(variables);
        if (keys.length === 0) return [template];

        const results: string[] = [];
        const maxLen = Math.max(...keys.map(k => variables[k].length));

        for (let i = 0; i < maxLen; i++) {
            let result = template;
            for (const key of keys) {
                const values = variables[key];
                result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), values[i % values.length]);
            }
            results.push(result);
        }
        return results;
    };

    const handleSubmit = async () => {
        if (!outputFolder) {
            alert('Please select an output folder');
            return;
        }

        const promptLines = prompts.split('\n').map(l => l.trim()).filter(Boolean);
        if (promptLines.length === 0) {
            alert('Please enter at least one prompt');
            return;
        }

        setSubmitting(true);
        try {
            const result = await api.createBatch({
                name: name || `Batch ${new Date().toLocaleString()}`,
                prompts: promptLines,
                mode,
                resolution,
                aspectRatio,
                duration,
                outputFolder,
                presetId: presetId || undefined,
                imageUrls: mode === 'image-to-video' ? imageUrls.split('\n').map(l => l.trim()).filter(Boolean) : undefined,
            });
            navigate(`/batch/${result.id}`);
        } catch (err: any) {
            alert(`Failed to create batch: ${err.message}`);
        } finally {
            setSubmitting(false);
        }
    };

    const promptCount = prompts.split('\n').filter(l => l.trim()).length;

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Create Batch Run</h1>
                <p className="page-subtitle">Configure and launch a batch of video generation jobs</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '24px' }}>
                {/* Main Form */}
                <div>
                    {/* Mode Selection */}
                    <div className="card mb-4">
                        <div className="card-title" style={{ marginBottom: '16px' }}>Generation Mode</div>
                        <div className="option-grid">
                            <button
                                className={`option-chip ${mode === 'text-to-video' ? 'active' : ''}`}
                                onClick={() => setMode('text-to-video')}
                            >
                                <Type size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px' }} />
                                Text to Video
                            </button>
                            <button
                                className={`option-chip ${mode === 'image-to-video' ? 'active' : ''}`}
                                onClick={() => setMode('image-to-video')}
                            >
                                <Image size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: '-2px' }} />
                                Image to Video
                            </button>
                        </div>
                    </div>

                    {/* Batch Name */}
                    <div className="form-group">
                        <label className="form-label">Batch Name</label>
                        <input className="form-input" placeholder="My video batch..." value={name} onChange={e => setName(e.target.value)} />
                    </div>

                    {/* Prompts */}
                    <div className="form-group">
                        <label className="form-label">
                            Prompts (one per line) · <span className="text-accent">{promptCount} prompts</span>
                        </label>
                        <textarea
                            className="form-textarea"
                            rows={8}
                            placeholder={"A cinematic shot of a mountain sunrise\nA futuristic city skyline at night\nAn underwater coral reef teeming with life\n..."}
                            value={prompts}
                            onChange={e => setPrompts(e.target.value)}
                        />
                        <p className="text-muted mt-2" style={{ fontSize: '12px' }}>
                            Use {'{{variable}}'} placeholders for template variables. Each line = one video job.
                        </p>
                    </div>

                    {mode === 'image-to-video' && (
                        <div className="form-group">
                            <label className="form-label">Image URLs (one per line, matching prompt order)</label>
                            <textarea
                                className="form-textarea"
                                rows={5}
                                placeholder={"https://example.com/image1.jpg\nhttps://example.com/image2.jpg"}
                                value={imageUrls}
                                onChange={e => setImageUrls(e.target.value)}
                            />
                        </div>
                    )}

                    {/* Video Settings */}
                    <div className="card">
                        <div className="card-title" style={{ marginBottom: '16px' }}>Video Settings</div>
                        <div className="form-group">
                            <label className="form-label">Resolution</label>
                            <div className="option-grid">
                                {RESOLUTIONS.map(r => (
                                    <button key={r} className={`option-chip ${resolution === r ? 'active' : ''}`} onClick={() => setResolution(r)}>
                                        {r}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Aspect Ratio</label>
                            <div className="option-grid">
                                {ASPECT_RATIOS.map(ar => (
                                    <button key={ar} className={`option-chip ${aspectRatio === ar ? 'active' : ''}`} onClick={() => setAspectRatio(ar)}>
                                        {ar}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Duration (seconds)</label>
                            <div className="option-grid">
                                {DURATIONS.map(d => (
                                    <button key={d} className={`option-chip ${duration === d ? 'active' : ''}`} onClick={() => setDuration(d)}>
                                        {d}s
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sidebar */}
                <div>
                    {/* Load Preset */}
                    <div className="card mb-4">
                        <div className="card-title" style={{ marginBottom: '12px' }}>Load Preset</div>
                        {presets.length > 0 ? (
                            <select className="form-select" value={presetId} onChange={e => handlePresetLoad(e.target.value)}>
                                <option value="">Select a preset...</option>
                                {presets.map(p => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                        ) : (
                            <p className="text-muted" style={{ fontSize: '13px' }}>No presets yet. Create one in the Presets page.</p>
                        )}
                    </div>

                    {/* Output Folder */}
                    <div className="card mb-4">
                        <div className="card-title" style={{ marginBottom: '12px' }}>Output Folder</div>
                        <button className="btn btn-secondary w-full" onClick={handleSelectFolder}>
                            <FolderOpen size={16} /> {outputFolder ? 'Change Folder' : 'Select Folder'}
                        </button>
                        {outputFolder && (
                            <p className="text-muted mt-2" style={{ fontSize: '12px', wordBreak: 'break-all' }}>
                                {outputFolder}
                            </p>
                        )}
                    </div>

                    {/* Summary */}
                    <div className="card mb-4">
                        <div className="card-title" style={{ marginBottom: '12px' }}>Batch Summary</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                            <div className="flex justify-between"><span className="text-muted">Mode</span><span>{mode}</span></div>
                            <div className="flex justify-between"><span className="text-muted">Jobs</span><span className="text-accent">{promptCount}</span></div>
                            <div className="flex justify-between"><span className="text-muted">Resolution</span><span>{resolution}</span></div>
                            <div className="flex justify-between"><span className="text-muted">Aspect Ratio</span><span>{aspectRatio}</span></div>
                            <div className="flex justify-between"><span className="text-muted">Duration</span><span>{duration}s</span></div>
                        </div>
                    </div>

                    {/* Submit */}
                    <button
                        className="btn btn-primary w-full"
                        onClick={handleSubmit}
                        disabled={submitting || !outputFolder || promptCount === 0}
                    >
                        <Zap size={16} />
                        {submitting ? 'Creating...' : `Launch ${promptCount} Jobs`}
                    </button>
                </div>
            </div>
        </div>
    );
}
