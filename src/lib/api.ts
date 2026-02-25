const API_BASE = 'http://127.0.0.1:3099/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: { 'Content-Type': 'application/json', ...options?.headers },
    });
    if (!res.ok) {
        const error = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(error.message || `HTTP ${res.status}`);
    }
    return res.json();
}

// ─── Providers ──────────────────────────────────────────
export const api = {
    // Health
    health: () => request<any>('/health'),

    // Providers
    getProviders: () => request<any[]>('/providers'),
    createProvider: (data: any) => request<any>('/providers', { method: 'POST', body: JSON.stringify(data) }),
    updateProvider: (id: string, data: any) => request<any>(`/providers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteProvider: (id: string) => request<any>(`/providers/${id}`, { method: 'DELETE' }),

    // Accounts
    getAccounts: () => request<any[]>('/accounts'),
    createAccount: (data: any) => request<any>('/accounts', { method: 'POST', body: JSON.stringify(data) }),
    updateAccount: (id: string, data: any) => request<any>(`/accounts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteAccount: (id: string) => request<any>(`/accounts/${id}`, { method: 'DELETE' }),

    // Presets
    getPresets: () => request<any[]>('/presets'),
    createPreset: (data: any) => request<any>('/presets', { method: 'POST', body: JSON.stringify(data) }),
    updatePreset: (id: string, data: any) => request<any>(`/presets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deletePreset: (id: string) => request<any>(`/presets/${id}`, { method: 'DELETE' }),

    // Batch Runs
    getBatches: () => request<any[]>('/batches'),
    getBatch: (id: string) => request<any>(`/batches/${id}`),
    createBatch: (data: any) => request<any>('/batches', { method: 'POST', body: JSON.stringify(data) }),
    pauseBatch: (id: string) => request<any>(`/batches/${id}/pause`, { method: 'POST' }),
    resumeBatch: (id: string) => request<any>(`/batches/${id}/resume`, { method: 'POST' }),
    cancelBatch: (id: string) => request<any>(`/batches/${id}/cancel`, { method: 'POST' }),

    // Jobs
    getJobs: (batchId: string, limit = 50, offset = 0) =>
        request<any[]>(`/batches/${batchId}/jobs?limit=${limit}&offset=${offset}`),
    retryJob: (id: string) => request<any>(`/jobs/${id}/retry`, { method: 'POST' }),

    // Export
    exportBatch: (id: string) => request<any>(`/batches/${id}/export`, { method: 'POST' }),

    // Settings
    getSettings: () => request<Record<string, string>>('/settings'),
    updateSettings: (data: Record<string, string>) =>
        request<any>('/settings', { method: 'PUT', body: JSON.stringify(data) }),
};
