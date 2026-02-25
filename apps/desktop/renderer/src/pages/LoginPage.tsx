import { useState } from 'react';
import { useStore } from '../store';
import { ipc } from '../api/ipcClient';
import { LogIn, LogOut, Shield, UserCheck, AlertCircle, Video } from 'lucide-react';

export function LoginPage() {
    const { accounts, refreshAccounts, addToast } = useStore();
    const [connecting, setConnecting] = useState(false);

    // Open Grok login window (BrowserWindow → accounts.x.ai)
    const handleGrokLogin = async () => {
        setConnecting(true);
        try {
            addToast('Opening Grok sign-in...', 'info');
            const result = await ipc.startLogin('grok');
            if (result?.error) {
                addToast(result.error, 'error');
            } else if (result?.success) {
                addToast('Grok account connected!', 'success');
                refreshAccounts();
            }
        } catch (err: any) {
            addToast(`Login failed: ${err.message}`, 'error');
        } finally {
            setConnecting(false);
        }
    };

    // Mock OAuth flow (for testing)
    const handleMockLogin = async () => {
        try {
            await ipc.startLogin('mock');
            addToast('Login started — check your browser', 'info');
        } catch (err: any) {
            addToast(`Login failed: ${err.message}`, 'error');
        }
    };

    const handleDisconnect = async (id: string) => {
        if (!confirm('Disconnect this account?')) return;
        try {
            await ipc.disconnect(id);
            addToast('Account disconnected', 'success');
            refreshAccounts();
        } catch (err: any) {
            addToast(`Disconnect failed: ${err.message}`, 'error');
        }
    };

    const statusIcons: Record<string, JSX.Element> = {
        connected: <UserCheck size={16} style={{ color: 'var(--success)' }} />,
        disconnected: <AlertCircle size={16} style={{ color: 'var(--text-muted)' }} />,
        expired: <AlertCircle size={16} style={{ color: 'var(--warning)' }} />,
        error: <AlertCircle size={16} style={{ color: 'var(--danger)' }} />,
    };

    return (
        <div>
            <div className="page-header flex justify-between items-center">
                <div>
                    <h1 className="page-title">Connected Accounts</h1>
                    <p className="page-subtitle">Sign in with your Grok account to generate videos</p>
                </div>
                <button className="btn btn-primary" onClick={handleGrokLogin} disabled={connecting}>
                    <LogIn size={16} /> {connecting ? 'Signing in...' : 'Sign in with Grok'}
                </button>
            </div>

            {/* Connected Accounts */}
            {accounts.length === 0 ? (
                <div className="empty-state">
                    <Video />
                    <h3>No accounts connected</h3>
                    <p>Sign in with your Grok account to start generating videos at scale.</p>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', marginTop: '20px' }}>
                        <button className="btn btn-primary" onClick={handleGrokLogin} disabled={connecting}
                            style={{ padding: '16px 32px', fontSize: '16px' }}>
                            <LogIn size={20} /> {connecting ? 'Signing in...' : 'Sign in with Grok'}
                        </button>
                        <p className="text-muted" style={{ fontSize: '13px', maxWidth: '360px', textAlign: 'center' }}>
                            Opens the Grok sign-in page. After you sign in, your session
                            is captured and stored securely on your machine.
                        </p>
                    </div>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '12px' }}>
                    {accounts.map((acc: any) => (
                        <div key={acc.id} className="card">
                            <div className="flex justify-between items-center">
                                <div className="flex items-center gap-3">
                                    {statusIcons[acc.status] || statusIcons.error}
                                    <div>
                                        <h3 style={{ fontSize: '15px', fontWeight: 700 }}>{acc.label}</h3>
                                        <p className="text-muted" style={{ fontSize: '12px' }}>
                                            {acc.providerName} · {acc.providerUserId || 'User'}
                                            {' · '}
                                            <span className={`badge badge-${acc.status}`}>{acc.status}</span>
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'right' }}>
                                        <div>Concurrency: {acc.concurrencyLimit}</div>
                                        <div>Rate: {acc.rateLimit}/min</div>
                                    </div>
                                    <button className="btn btn-secondary btn-sm" onClick={() => handleDisconnect(acc.id)}>
                                        <LogOut size={14} /> Disconnect
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}

                    <button className="btn btn-primary" style={{ width: 'fit-content' }} onClick={handleGrokLogin} disabled={connecting}>
                        <LogIn size={14} /> Add Another Account
                    </button>
                </div>
            )}

            {/* Security info */}
            <div className="card mt-4" style={{ borderColor: 'rgba(108, 92, 231, 0.2)' }}>
                <div className="card-title mb-2">
                    <Shield size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '6px' }} />
                    Security
                </div>
                <ul style={{ fontSize: '13px', color: 'var(--text-muted)', lineHeight: 2, paddingLeft: '20px' }}>
                    <li>Session stored securely in your OS keychain via Keytar</li>
                    <li>No passwords or tokens are stored in plain text</li>
                    <li>Your credentials never leave your machine</li>
                    <li>Sign in opens a secure window — same as your browser</li>
                </ul>
            </div>

            {/* Mock OAuth (for dev/testing) */}
            <div className="card mt-4" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
                <div className="flex justify-between items-center">
                    <div>
                        <div className="card-title" style={{ fontSize: '13px' }}>Mock Provider (Testing)</div>
                        <p className="text-muted" style={{ fontSize: '11px' }}>OAuth flow for local testing with MockProvider</p>
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={handleMockLogin}>
                        <LogIn size={12} /> OAuth Test
                    </button>
                </div>
            </div>
        </div>
    );
}
