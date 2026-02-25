import { api } from '../lib/api';
import { Download } from 'lucide-react';
import { useState } from 'react';

interface ExportButtonProps {
    batchId: string;
    disabled?: boolean;
}

export function ExportButton({ batchId, disabled }: ExportButtonProps) {
    const [exporting, setExporting] = useState(false);

    const handleExport = async () => {
        setExporting(true);
        try {
            const result = await api.exportBatch(batchId);
            alert(`ZIP exported successfully!\n\nPath: ${result.zipPath}\nSize: ${(result.size / 1024 / 1024).toFixed(2)} MB`);
        } catch (err: any) {
            alert(`Export failed: ${err.message}`);
        } finally {
            setExporting(false);
        }
    };

    return (
        <button className="btn btn-success" onClick={handleExport} disabled={disabled || exporting}>
            <Download size={16} /> {exporting ? 'Exporting...' : 'Export ZIP'}
        </button>
    );
}
