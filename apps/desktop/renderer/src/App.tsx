import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { StoreProvider } from './store';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { PresetsPage } from './pages/PresetsPage';
import { BatchMonitorPage } from './pages/BatchMonitorPage';
import { GalleryPage } from './pages/GalleryPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
    return (
        <StoreProvider>
            <BrowserRouter>
                <Routes>
                    <Route element={<Layout />}>
                        <Route path="/" element={<DashboardPage />} />
                        <Route path="/accounts" element={<LoginPage />} />
                        <Route path="/project/:id" element={<ProjectDetailPage />} />
                        <Route path="/presets" element={<PresetsPage />} />
                        <Route path="/batch/:id" element={<BatchMonitorPage />} />
                        <Route path="/gallery/:batchId" element={<GalleryPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </StoreProvider>
    );
}
