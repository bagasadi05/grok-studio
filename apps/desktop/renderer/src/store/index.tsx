import { useState, useEffect, useCallback, createContext, useContext, ReactNode } from 'react';
import { ipc } from '../api/ipcClient';

interface AppState {
    accounts: any[];
    projects: any[];
    presets: any[];
    settings: Record<string, string>;
    toasts: Toast[];
}

interface Toast {
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
}

interface StoreContext extends AppState {
    refreshAccounts: () => Promise<void>;
    refreshProjects: () => Promise<void>;
    refreshPresets: () => Promise<void>;
    refreshSettings: () => Promise<void>;
    addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<StoreContext | null>(null);

let toastCounter = 0;

export function StoreProvider({ children }: { children: ReactNode }) {
    const [accounts, setAccounts] = useState<any[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [presets, setPresets] = useState<any[]>([]);
    const [settings, setSettings] = useState<Record<string, string>>({});
    const [toasts, setToasts] = useState<Toast[]>([]);

    const addToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
        const id = ++toastCounter;
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
    }, []);

    const refreshAccounts = useCallback(async () => {
        try {
            const data = await ipc.listAccounts();
            if (data) setAccounts(data);
        } catch (err: any) {
            addToast(err.message, 'error');
        }
    }, [addToast]);

    const refreshProjects = useCallback(async () => {
        try {
            const data = await ipc.listProjects();
            if (data) setProjects(data);
        } catch (err: any) {
            addToast(err.message, 'error');
        }
    }, [addToast]);

    const refreshPresets = useCallback(async () => {
        try {
            const data = await ipc.listPresets();
            if (data) setPresets(data);
        } catch (err: any) {
            addToast(err.message, 'error');
        }
    }, [addToast]);

    const refreshSettings = useCallback(async () => {
        try {
            const data = await ipc.getSettings();
            if (data) setSettings(data);
        } catch (err: any) {
            addToast(err.message, 'error');
        }
    }, [addToast]);

    useEffect(() => {
        refreshAccounts();
        refreshProjects();
        refreshPresets();
        refreshSettings();
    }, []);

    // IPC event listeners
    useEffect(() => {
        const cleanups = [
            ipc.onAuthConnected((data) => {
                addToast(`Account connected: ${data.label}`, 'success');
                refreshAccounts();
            }),
            ipc.onAuthError((data) => {
                addToast(`Auth error: ${data.message}`, 'error');
            }),
        ];
        return () => cleanups.forEach(fn => fn());
    }, [addToast, refreshAccounts]);

    return (
        <AppContext.Provider value={{
            accounts, projects, presets, settings, toasts,
            refreshAccounts, refreshProjects, refreshPresets, refreshSettings, addToast,
        }}>
            {children}
            {/* Toast Container */}
            <div className="toast-container">
                {toasts.map(t => (
                    <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
                ))}
            </div>
        </AppContext.Provider>
    );
}

export function useStore() {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error('useStore must be inside StoreProvider');
    return ctx;
}
