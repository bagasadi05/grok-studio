import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, Users, Layers, MonitorPlay, Settings, LogIn } from 'lucide-react';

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
                        <LayoutDashboard size={18} /> Dashboard
                    </NavLink>
                    <NavLink to="/accounts" className={({ isActive }) => isActive ? 'active' : ''}>
                        <LogIn size={18} /> Accounts
                    </NavLink>
                    <NavLink to="/presets" className={({ isActive }) => isActive ? 'active' : ''}>
                        <Layers size={18} /> Presets
                    </NavLink>
                    <NavLink to="/settings" className={({ isActive }) => isActive ? 'active' : ''}>
                        <Settings size={18} /> Settings
                    </NavLink>
                </nav>
                <div className="sidebar-footer">
                    <div className="sidebar-status">
                        <span className="status-dot"></span>
                        Backend Active
                    </div>
                </div>
            </aside>
            <main className="main-content">
                <Outlet />
            </main>
        </div>
    );
}
