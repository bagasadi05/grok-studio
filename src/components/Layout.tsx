import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, PlusCircle, Key, Sliders, Settings as SettingsIcon, Layers } from 'lucide-react';

export function Layout() {
    return (
        <div className="app-layout">
            <aside className="sidebar">
                <div className="sidebar-header">
                    <div className="sidebar-logo">Grok Studio</div>
                    <div className="sidebar-subtitle">Batch Video Engine</div>
                </div>
                <nav className="sidebar-nav">
                    <NavLink to="/" end className={({ isActive }) => isActive ? 'active' : ''}>
                        <LayoutDashboard /> Dashboard
                    </NavLink>
                    <NavLink to="/batch/new" className={({ isActive }) => isActive ? 'active' : ''}>
                        <PlusCircle /> New Batch
                    </NavLink>
                    <NavLink to="/presets" className={({ isActive }) => isActive ? 'active' : ''}>
                        <Layers /> Presets
                    </NavLink>
                    <NavLink to="/providers" className={({ isActive }) => isActive ? 'active' : ''}>
                        <Key /> Providers
                    </NavLink>
                    <NavLink to="/settings" className={({ isActive }) => isActive ? 'active' : ''}>
                        <SettingsIcon /> Settings
                    </NavLink>
                </nav>
                <div className="sidebar-footer">
                    <div className="sidebar-status">
                        <span className="status-dot"></span>
                        Backend Connected
                    </div>
                </div>
            </aside>
            <main className="main-content">
                <Outlet />
            </main>
        </div>
    );
}
