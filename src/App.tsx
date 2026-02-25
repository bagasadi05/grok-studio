import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { BatchCreate } from './components/BatchCreate';
import { BatchDetail } from './components/BatchDetail';
import { ProviderManager } from './components/ProviderManager';
import { PresetEditor } from './components/PresetEditor';
import { Settings } from './components/Settings';

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route element={<Layout />}>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/batch/new" element={<BatchCreate />} />
                    <Route path="/batch/:id" element={<BatchDetail />} />
                    <Route path="/providers" element={<ProviderManager />} />
                    <Route path="/presets" element={<PresetEditor />} />
                    <Route path="/settings" element={<Settings />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
}
