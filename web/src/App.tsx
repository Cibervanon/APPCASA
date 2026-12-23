import { useEffect } from 'react';
import {
  Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate,
} from 'react-router-dom';
import {
  AuthProvider, ThemeProvider, ToastProvider, UpdateProvider, useAuth, useUpdate,
} from './state';
import { Avatar, FullScreenLoader } from './components/ui';
import { Icon, type IconName } from './components/icons';
import SetupPage from './pages/SetupPage';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import MonthPage from './pages/MonthPage';
import MoneyPage from './pages/MoneyPage';
import GoalsPage from './pages/GoalsPage';
import TasksPage from './pages/TasksPage';
import FamilyPage from './pages/FamilyPage';
import SettingsPage from './pages/SettingsPage';
import PrintPage from './pages/PrintPage';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const MAIN_NAV: NavItem[] = [
  { to: '/', label: 'Hoy', icon: 'home' },
  { to: '/mes', label: 'Mes', icon: 'calendar' },
  { to: '/dinero', label: 'Dinero', icon: 'wallet' },
  { to: '/metas', label: 'Metas', icon: 'target' },
  { to: '/ajustes', label: 'Ajustes', icon: 'sliders' },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/tareas', label: 'Tareas', icon: 'checklist' },
  { to: '/familia', label: 'Familia', icon: 'people' },
];

function UpdateBanner() {
  const { updateReady, applying, applyUpdate } = useUpdate();
  if (!updateReady) return null;
  return (
    <button type="button" className="update-banner" onClick={applyUpdate} disabled={applying}>
      <Icon name="sparkles" size={17} />
      <span>{applying ? 'Actualizando AppCasa…' : 'Hay una actualización disponible'}</span>
      <strong>{applying ? '' : 'Actualizar'}</strong>
    </button>
  );
}

function Layout() {
  const { user, settings, logout } = useAuth();
  const { updateReady, applying, applyUpdate } = useUpdate();
  const navigate = useNavigate();
  const location = useLocation();
  const familyName = settings?.familyName || 'AppCasa';
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (!user) return null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="home" size={20} /></div>
          <div>
            <div className="brand-name">{familyName}</div>
            <div className="brand-sub">Tareas y propinas</div>
          </div>
        </div>

        <nav className="side-nav" aria-label="Principal">
          {MAIN_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
            >
              <Icon name={item.icon} size={21} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {isAdmin && (
          <>
            <div className="side-label">Administración</div>
            <nav className="side-nav" aria-label="Administración">
              {ADMIN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
                >
                  <Icon name={item.icon} size={21} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        )}

        <div className="side-foot">
          <div className="side-user">
            <Avatar name={user.name} color={user.color} avatar={user.avatar} size={38} />
            <div>
              <div className="side-user-name">{user.name}</div>
              <div className="side-user-role">{isAdmin ? 'Administrador/a' : 'Hijo/a'}</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Cerrar sesión"
            onClick={async () => { await logout(); navigate('/login', { replace: true }); }}
          >
            <Icon name="logout" size={20} />
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="main-inner">
          {updateReady && (
            <button type="button" className="update-banner" onClick={applyUpdate} disabled={applying}>
              <Icon name="sparkles" size={17} />
              <span>{applying ? 'Actualizando AppCasa…' : 'Hay una actualización disponible'}</span>
              <strong>{applying ? '' : 'Actualizar'}</strong>
            </button>
          )}
          <Outlet />
        </div>
      </main>

      <nav className="tabbar" aria-label="Principal">
        {MAIN_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}
          >
            <Icon name={item.icon} size={24} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Protected() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Layout />;
}

function AdminOnly() {
  const { user } = useAuth();
  if (user?.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}

function AppRoutes() {
  const { ready, user, setupDone } = useAuth();
  if (!ready) return <FullScreenLoader />;
  const fallback = user ? '/' : setupDone ? '/login' : '/setup';
  return (
    <Routes>
      <Route path="/setup" element={setupDone ? <Navigate to={fallback} replace /> : <SetupPage />} />
      <Route path="/login" element={!setupDone ? <Navigate to="/setup" replace /> : user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route element={<Protected />}>
        <Route index element={<HomePage />} />
        <Route path="mes" element={<MonthPage />} />
        <Route path="dinero" element={<MoneyPage />} />
        <Route path="metas" element={<GoalsPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="imprimir" element={<PrintPage />} />
        <Route element={<AdminOnly />}>
          <Route path="tareas" element={<TasksPage />} />
          <Route path="familia" element={<FamilyPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={fallback} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <UpdateProvider>
            <AppRoutes />
          </UpdateProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export { Link };
