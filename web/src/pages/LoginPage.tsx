import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../state';
import { Avatar, PinPad, Sheet } from '../components/ui';
import { Icon } from '../components/icons';
import type { Account, User } from '../types';

export default function LoginPage() {
  const { accounts, refreshAccounts, onLoggedIn } = useAuth();
  const navigate = useNavigate();
  const [familyName, setFamilyName] = useState('');
  const [selected, setSelected] = useState<Account | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => { refreshAccounts(); }, [refreshAccounts]);

  useEffect(() => {
    api<{ familyName: string }>('/auth/status')
      .then((s) => setFamilyName(s.familyName))
      .catch(() => {});
  }, []);

  function choose(account: Account) {
    setSelected(account);
    setPassword('');
    setError('');
    setErrorKey(0);
  }

  function close() {
    if (busy) return;
    setSelected(null);
    setPassword('');
    setError('');
  }

  async function login(account: Account, secret: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api<{ user: User }>('/auth/login', { method: 'POST', body: { userId: account.id, secret } });
      onLoggedIn(res.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setErrorKey((k) => k + 1);
      if (account.role === 'admin') setPassword('');
    } finally {
      setBusy(false);
    }
  }

  function submitPassword(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (!password) { setError('Escribe tu contraseña'); return; }
    login(selected, password);
  }

  const isPinError = !!selected && selected.role === 'child' && !!error;

  return (
    <div className="auth-screen">
      <div className="auth-bg" aria-hidden="true"><span className="blob blob-1" /><span className="blob blob-2" /><span className="blob blob-3" /></div>
      <div className="auth-card login-card">
        <div className="auth-brand">
          <span className="brand-mark big"><Icon name="home" size={28} /></span>
        </div>
        <h1 className="auth-title">{familyName || 'AppCasa'}</h1>
        <p className="auth-sub">¿Quién eres?</p>

        {accounts.length === 0 ? (
          <div className="form-block">
            <p className="sheet-text">No se han podido cargar las cuentas. Comprueba la conexión con el NAS e inténtalo de nuevo.</p>
            <button type="button" className="btn btn-secondary btn-grow" onClick={() => refreshAccounts()}>Reintentar</button>
          </div>
        ) : (
          <div className="account-grid">
            {accounts.map((account) => (
              <button
                key={account.id}
                type="button"
                className="account-btn"
                onClick={() => choose(account)}
              >
                <Avatar name={account.name} color={account.color} avatar={account.avatar} size={76} />
                <span className="account-name">{account.name}</span>
                <span className="account-role">{account.role === 'admin' ? 'Administrador/a' : 'Hijo/a'}</span>
              </button>
            ))}
          </div>
        )}

        <p className="auth-foot">
          <Icon name="lock" size={14} /> Privado · Los datos se quedan en tu casa
        </p>
      </div>

      <Sheet
        open={!!selected}
        onClose={close}
        title={selected ? `Hola, ${selected.name}` : ''}
        subtitle={selected?.role === 'child' ? 'Escribe tu PIN de 4 números' : 'Escribe tu contraseña'}
      >
        {selected && selected.role === 'child' && (
          <div className="pin-login">
            <div className="pin-login-avatar">
              <Avatar name={selected.name} color={selected.color} avatar={selected.avatar} size={64} />
            </div>
            <PinPad
              errorKey={errorKey}
              disabled={busy}
              onComplete={(pin) => login(selected, pin)}
            />
            <p className={`form-error center ${error ? '' : 'invisible'}`} role="alert">{error || ' '}</p>
          </div>
        )}

        {selected && selected.role === 'admin' && (
          <form onSubmit={submitPassword} className="form-block">
            <div className="pin-login-avatar">
              <Avatar name={selected.name} color={selected.color} avatar={selected.avatar} size={64} />
            </div>
            <label className="field">
              <span className="field-label">Contraseña</span>
              <input
                className="field-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
            </label>
            {error && <p className="form-error center" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-grow" disabled={busy}>
              {busy ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
        )}

        {!selected?.role || isPinError ? null : null}
      </Sheet>
    </div>
  );
}
