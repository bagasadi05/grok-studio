import { useState, useCallback } from 'react';

export function useApi<T>(apiCall: (...args: any[]) => Promise<T>) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const execute = useCallback(async (...args: any[]): Promise<T | null> => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiCall(...args);
            setData(result);
            return result;
        } catch (err: any) {
            setError(err.message || 'An error occurred');
            return null;
        } finally {
            setLoading(false);
        }
    }, [apiCall]);

    return { data, loading, error, execute, setData };
}
