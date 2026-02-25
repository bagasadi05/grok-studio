import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useIPC } from '../hooks/useIPC';
import { Provider, Account } from '../types';
import { Plus, Trash2, Edit, Save, X, Shield, Eye, EyeOff } from 'lucide-react';

export function ProviderManager() {
    const { encryptToken } = useIPC();
    const [providers, setProviders] = useState<Provider[]>([]);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [showProviderModal, setShowProviderModal] = useState(false);
    const [showAccountModal, setShowAccountModal] = useState(false);
    const [editProvider, setEditProvider] = useState<Partial<Provider>>({});
    const [editAccount, setEditAccount] = useState<any>({});
    const [showToken, setShowToken] = useState(false);

    const fetchData = async () => {
        const [p, a] = await Promise.all([api.getProviders(), api.getAccounts()]);
        setProviders(p);
        setAccounts(a);
    };

    useEffect(() => { fetchData(); }, []);

    // Provider CRUD
    const handleSaveProvider = async () => {
        if (!editProvider.name || !editProvider.baseUrl) return;
        if (editProvider.id) {
            await api.updateProvider(editProvider.id, editProvider);
        } else {
            await api.createProvider({ name: editProvider.name, type: editProvider.type || 'both', baseUrl: editProvider.baseUrl });
        }
        setShowProviderModal(false);
        setEditProvider({});
        fetchData();
    };

    const handleDeleteProvider = async (id: string) => {
        if (confirm('Delete this provider and all its accounts?')) {
            await api.deleteProvider(id);
            fetchData();
        }
    };

    // Account CRUD
    const handleSaveAccount = async () => {
        if (!editAccount.label || !editAccount.providerId) return;

        let data = { ...editAccount };
        if (editAccount.plainToken) {
            data.encryptedToken = await encryptToken(editAccount.plainToken);
            delete data.plainToken;
        }

        if (editAccount.id) {
            await api.updateAccount(editAccount.id, data);
        } else {
            await api.createAccount(data);
        }
        setShowAccountModal(false);
        setEditAccount({});
        fetchData();
    };

    const handleDeleteAccount = async (id: string) => {
        if (confirm('Delete this account?')) {
            await api.deleteAccount(id);
            fetchData();
        }
    };

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Providers & Accounts</h1>
                <p className="page-subtitle">Manage your video generation API providers and multi-account tokens</p>
            </div>

            {/* Providers */}
            <div className="card mb-4">
                <div className="card-header">
                    <span className="card-title">Providers</span>
                    <button className="btn btn-primary btn-sm" onClick={() => { setEditProvider({}); setShowProviderModal(true); }}>
                        <Plus size={14} /> Add Provider
                    </button>
                </div>
                {providers.length === 0 ? (
                    <div className="empty-state" style={{ padding: '40px' }}>
                        <Shield />
                        <h3>No providers configured</h3>
                        <p>Add a video generation provider to get started</p>
                    </div>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr><th>Name</th><th>Type</th><th>Base URL</th><th>Accounts</th><th>Actions</th></tr>
                            </thead>
                            <tbody>
                                {providers.map(p => (
                                    <tr key={p.id}>
                                        <td style={{ fontWeight: 600 }}>{p.name}</td>
                                        <td><span className="badge badge-active">{p.type}</span></td>
                                        <td className="text-muted" style={{ fontFamily: 'monospace', fontSize: '12px' }}>{p.baseUrl}</td>
                                        <td>{p.accounts?.length || 0}</td>
                                        <td>
                                            <div className="flex gap-2">
                                                <button className="btn-icon" onClick={() => { setEditProvider(p); setShowProviderModal(true); }}><Edit size={14} /></button>
                                                <button className="btn-icon" onClick={() => handleDeleteProvider(p.id)}><Trash2 size={14} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Accounts */}
            <div className="card">
                <div className="card-header">
                    <span className="card-title">Accounts</span>
                    <button
                        className="btn btn-primary btn-sm"
                        onClick={() => { setEditAccount({}); setShowAccountModal(true); }}
                        disabled={providers.length === 0}
                    >
                        <Plus size={14} /> Add Account
                    </button>
                </div>
                {accounts.length === 0 ? (
                    <div className="empty-state" style={{ padding: '40px' }}>
                        <h3>No accounts yet</h3>
                        <p>Add provider accounts with API tokens to start generating videos</p>
                    </div>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr><th>Label</th><th>Provider</th><th>Token</th><th>Concurrency</th><th>Rate Limit</th><th>Status</th><th>Actions</th></tr>
                            </thead>
                            <tbody>
                                {accounts.map(a => (
                                    <tr key={a.id}>
                                        <td style={{ fontWeight: 600 }}>{a.label}</td>
                                        <td>{a.provider?.name || '—'}</td>
                                        <td className="text-muted" style={{ fontFamily: 'monospace' }}>••••••••</td>
                                        <td>{a.maxConcurrency}</td>
                                        <td>{a.rateLimit}/min</td>
                                        <td><span className={`badge ${a.isActive ? 'badge-completed' : 'badge-cancelled'}`}>{a.isActive ? 'Active' : 'Inactive'}</span></td>
                                        <td>
                                            <div className="flex gap-2">
                                                <button className="btn-icon" onClick={() => { setEditAccount({ ...a, plainToken: '' }); setShowAccountModal(true); }}><Edit size={14} /></button>
                                                <button className="btn-icon" onClick={() => handleDeleteAccount(a.id)}><Trash2 size={14} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Provider Modal */}
            {showProviderModal && (
                <div className="modal-overlay" onClick={() => setShowProviderModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <span className="modal-title">{editProvider.id ? 'Edit Provider' : 'Add Provider'}</span>
                            <button className="btn-icon" onClick={() => setShowProviderModal(false)}><X size={16} /></button>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Name</label>
                            <input className="form-input" placeholder="e.g. Runway, Pika, Luma" value={editProvider.name || ''} onChange={e => setEditProvider({ ...editProvider, name: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Type</label>
                            <select className="form-select" value={editProvider.type || 'both'} onChange={e => setEditProvider({ ...editProvider, type: e.target.value as any })}>
                                <option value="text-to-video">Text to Video</option>
                                <option value="image-to-video">Image to Video</option>
                                <option value="both">Both</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Base URL</label>
                            <input className="form-input" placeholder="https://api.provider.com/v1" value={editProvider.baseUrl || ''} onChange={e => setEditProvider({ ...editProvider, baseUrl: e.target.value })} />
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowProviderModal(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handleSaveProvider}><Save size={14} /> Save</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Account Modal */}
            {showAccountModal && (
                <div className="modal-overlay" onClick={() => setShowAccountModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <span className="modal-title">{editAccount.id ? 'Edit Account' : 'Add Account'}</span>
                            <button className="btn-icon" onClick={() => setShowAccountModal(false)}><X size={16} /></button>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Label</label>
                            <input className="form-input" placeholder="e.g. Account #1" value={editAccount.label || ''} onChange={e => setEditAccount({ ...editAccount, label: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Provider</label>
                            <select className="form-select" value={editAccount.providerId || ''} onChange={e => setEditAccount({ ...editAccount, providerId: e.target.value })}>
                                <option value="">Select provider...</option>
                                {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">API Token</label>
                            <div style={{ position: 'relative' }}>
                                <input
                                    className="form-input"
                                    type={showToken ? 'text' : 'password'}
                                    placeholder={editAccount.id ? 'Leave empty to keep current' : 'sk-...'}
                                    value={editAccount.plainToken || ''}
                                    onChange={e => setEditAccount({ ...editAccount, plainToken: e.target.value })}
                                />
                                <button
                                    className="btn-icon"
                                    style={{ position: 'absolute', right: '4px', top: '4px', border: 'none' }}
                                    onClick={() => setShowToken(!showToken)}
                                >
                                    {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                            </div>
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Max Concurrency</label>
                                <input className="form-input" type="number" min={1} max={20} value={editAccount.maxConcurrency || 3} onChange={e => setEditAccount({ ...editAccount, maxConcurrency: parseInt(e.target.value) })} />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Rate Limit (/min)</label>
                                <input className="form-input" type="number" min={1} max={1000} value={editAccount.rateLimit || 60} onChange={e => setEditAccount({ ...editAccount, rateLimit: parseInt(e.target.value) })} />
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button className="btn btn-secondary" onClick={() => setShowAccountModal(false)}>Cancel</button>
                            <button className="btn btn-primary" onClick={handleSaveAccount}><Save size={14} /> Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
