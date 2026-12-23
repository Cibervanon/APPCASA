import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import { api, ApiError } from './api';
import type { Account, SettingsData, User } from './types';
import { flushQueue } from './offline';

// ---------------------------------------------------------------------------
// Tema (claro / oscuro / automático)
// ---------------------------------------------------------------------------
export type ThemeMode = 'light' | 'auto' | 'dark';

interface ThemeCtx {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeCtx>({ theme: 'auto', setTheme: () => {} });
export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('casa.theme');
    return saved === 'light' || saved === 'dark' || saved === 'auto' ? saved : 'auto';
  });

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && media.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    try { localStorage.setItem('casa.theme', theme); } catch { /* ignorar */ }
    if (theme === 'auto') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// ---------------------------------------------------------------------------
// Avisos flotantes (con botón de deshacer)
// ---------------------------------------------------------------------------
interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

interface ToastState extends ToastOptions {
  id: number;
  message: string;
}

interface ToastCtx {
  toast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastCtx>({ toast: () => {} });
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<ToastState | null>(null);
  const counter = useRef(0);
  const timer = useRef<number | null>(null);

  const toast = useCallback((message: string, options: ToastOptions = {}) => {
    counter.current += 1;
    const id = counter.current;
    setCurrent({ id, message, ...options });
    if (timer.current) window.clearTimeout(timer.current);
    const duration = options.duration ?? (options.actionLabel ? 5000 : 3000);
    timer.current = window.setTimeout(() => {
      setCurrent((c) => (c && c.id === id ? null : c));
    }, duration);
  }, []);

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {current && (
        <div className="toast-wrap" role="status" aria-live="polite">
          <div className="toast" key={current.id}>
            <span className="toast-msg">{current.message}</span>
            {current.actionLabel && (
              <button
                className="toast-action"
                onClick={() => {
                  const fn = current.onAction;
                  setCurrent(null);
                  fn?.();
                }}
              >
                {current.actionLabel}
              </button>
            )}
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------------
interface AuthCtx {
  user: User | null;
  ready: boolean;
  setupDone: boolean;
  accounts: Account[];
  settings: SettingsData | null;
  refreshAccounts: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  onLoggedIn: (user: User) => void;
  updateUser: (user: User) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function useAuth(): AuthCtx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [setupDone, setSetupDone] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<SettingsData | null>(null);

  const refreshAccounts = useCallback(async () => {
    try { setAccounts(await api<Account[]>('/auth/accounts')); } catch { /* sin conexión */ }
  }, []);

  const refreshSettings = useCallback(async () => {
    try { setSettings(await api<SettingsData>('/settings')); } catch { /* sin conexión */ }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const status = await api<{ setupDone: boolean; user: User | null }>('/auth/status');
        if (!alive) return;
        setSetupDone(status.setupDone);
        if (status.setupDone) {
          if (status.user) setUser(status.user);
          await refreshAccounts();
        }
      } catch {
        // Servidor caído: la pantalla de login mostrará el error.
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [refreshAccounts]);

  useEffect(() => {
    if (user) refreshSettings();
    else setSettings(null);
  }, [user, refreshSettings]);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    const onOnline = () => { flushQueue().catch(() => {}); };
    window.addEventListener('casa:unauthorized', onUnauthorized);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('casa:unauthorized', onUnauthorized);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const onLoggedIn = useCallback((next: User) => {
    setSetupDone(true);
    setUser(next);
  }, []);

  const updateUser = useCallback((next: User) => {
    setUser(next);
  }, []);

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignorar */ }
    setUser(null);
    setSettings(null);
    refreshAccounts();
  }, [refreshAccounts]);

  const value = useMemo<AuthCtx>(
    () => ({ user, ready, setupDone, accounts, settings, refreshAccounts, refreshSettings, onLoggedIn, updateUser, logout }),
    [user, ready, setupDone, accounts, settings, refreshAccounts, refreshSettings, onLoggedIn, updateUser, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ---------------------------------------------------------------------------
// Actualizaciones de la app (service worker + versión del servidor)
// ---------------------------------------------------------------------------
export type UpdateStatus = 'idle' | 'checking' | 'uptodate' | 'available' | 'error';

interface UpdateCtx {
  updateReady: boolean;
  applying: boolean;
  checking: boolean;
  status: UpdateStatus;
  checkForUpdates: () => Promise<void>;
  applyUpdate: () => Promise<void>;
}

const UpdateContext = createContext<UpdateCtx | null>(null);

export function useUpdate(): UpdateCtx {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error('useUpdate debe usarse dentro de UpdateProvider');
  return ctx;
}

export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
export const BUILD_ID: string = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';

export function UpdateProvider({ children }: { children: ReactNode }) {
  const [updateReady, setUpdateReady] = useState(false);
  const [applying, setApplying] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || import.meta.env.DEV) return undefined;
    let disposed = false;
    let lastCheck = Date.now();

    const watchInstalling = (reg: ServiceWorkerRegistration) => {
      const worker = reg.installing;
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller && !disposed) {
          setUpdateReady(true);
        }
      });
    };

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (disposed) return;
        regRef.current = reg;
        if (reg.waiting) setUpdateReady(true);
        reg.addEventListener('updatefound', () => watchInstalling(reg));
      })
      .catch(() => { /* sin service worker (por ejemplo, contexto no seguro) */ });

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const reg = regRef.current;
      if (reg && Date.now() - lastCheck > 5 * 60 * 1000) {
        lastCheck = Date.now();
        reg.update().catch(() => {});
      }
    };
    const onControllerChange = () => {
      if (reloadingRef.current) window.location.reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisible);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const checkForUpdates = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setChecking(true);
    setStatus('checking');
    try {
      if (import.meta.env.DEV) {
        setStatus('uptodate');
        return;
      }
      const reg = regRef.current || (await navigator.serviceWorker?.getRegistration?.()) || null;
      if (reg) {
        try { await reg.update(); } catch { /* seguimos con la comprobación de versión */ }
        await new Promise((resolve) => setTimeout(resolve, 900));
        if (reg.waiting || (reg.installing && reg.installing.state === 'installed')) {
          setUpdateReady(true);
          setStatus('available');
          return;
        }
      }
      let serverBuild = '';
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (res.ok) serverBuild = ((await res.json()) as { buildId?: string }).buildId || '';
      } catch { /* sin red */ }
      if (serverBuild && serverBuild !== BUILD_ID) {
        setUpdateReady(true);
        setStatus('available');
        return;
      }
      setStatus(reg ? 'uptodate' : 'error');
    } catch {
      setStatus('error');
    } finally {
      busyRef.current = false;
      setChecking(false);
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    setApplying(true);
    try {
      const reg = regRef.current || (await navigator.serviceWorker?.getRegistration?.()) || null;
      if (reg && reg.waiting) {
        reloadingRef.current = true;
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.setTimeout(() => window.location.reload(), 1500);
        return;
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  }, []);

  const value = useMemo<UpdateCtx>(
    () => ({ updateReady, applying, checking, status, checkForUpdates, applyUpdate }),
    [updateReady, applying, checking, status, checkForUpdates, applyUpdate],
  );
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export { ApiError };
