import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../state';
import { ColorPicker, EmojiPicker } from '../components/ui';
import { Icon } from '../components/icons';
import type { User } from '../types';

interface AdminDraft {
  name: string;
  password: string;
  confirm: string;
  color: string;
  avatar: string;
}

const AVATARS = ['👩', '👨', '🧑', '👩‍🦰', '👨‍🦱', '👵', '👴', '🙂'];
const DEFAULT_COLORS = ['#0A84FF', '#34C759'];

export default function SetupPage() {
  const { onLoggedIn, refreshAccounts } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [familyName, setFamilyName] = useState('');
  const [admins, setAdmins] = useState<AdminDraft[]>([
    { name: '', password: '', confirm: '', color: DEFAULT_COLORS[0]!, avatar: '👩' },
    { name: '', password: '', confirm: '', color: DEFAULT_COLORS[1]!, avatar: '👨' },
  ]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setAdmin = (index: number, patch: Partial<AdminDraft>) => {
    setAdmins((list) => list.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  };

  function validateStep(): string | null {
    if (step === 0) return familyName.trim() ? null : 'Escribe el nombre de la familia';
    const admin = admins[step - 1]!;
    if (!admin.name.trim()) return 'Escribe un nombre';
    if (admin.password.length < 8) return 'La contraseña debe tener al menos 8 caracteres';
    if (admin.password !== admin.confirm) return 'Las contraseñas no coinciden';
    if (step === 2 && admins[0]!.name.trim().toLowerCase() === admins[1]!.name.trim().toLowerCase()) {
      return 'Los dos administradores deben tener nombres distintos';
    }
    return null;
  }

  function next() {
    const problem = validateStep();
    if (problem) { setError(problem); return; }
    setError('');
    setStep((s) => s + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step < 2) { next(); return; }
    const problem = validateStep();
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api<{ user: User }>('/auth/setup', {
        method: 'POST',
        body: {
          familyName: familyName.trim(),
          admins: admins.map((a) => ({
            name: a.name.trim(),
            password: a.password,
            color: a.color,
            avatar: a.avatar,
          })),
        },
      });
      onLoggedIn(res.user);
      await refreshAccounts();
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-bg" aria-hidden="true"><span className="blob blob-1" /><span className="blob blob-2" /></div>
      <div className="auth-card setup-card">
        <div className="auth-brand">
          <span className="brand-mark big"><Icon name="home" size={28} /></span>
          <span className="auth-brand-name">AppCasa</span>
        </div>
        <h1 className="auth-title">Prepara tu casa</h1>
        <p className="auth-sub">Solo se hace una vez. Todo se guarda en tu NAS.</p>

        <div className="steps" aria-label={`Paso ${step + 1} de 3`}>
          {[0, 1, 2].map((i) => <span key={i} className={`step-dot ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`} />)}
        </div>

        <form onSubmit={submit} noValidate>
          {step === 0 && (
            <div className="form-block">
              <p className="eyebrow">Paso 1 de 3</p>
              <h2 className="block-title">¿Cómo se llama la familia?</h2>
              <label className="field">
                <span className="field-label">Nombre de la familia</span>
                <input
                  className="field-input"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="Por ejemplo: Casa de los Ruiz"
                  maxLength={40}
                  autoFocus
                />
              </label>
              <div className="info-box">
                <p className="info-box-title">Tareas y tarifas iniciales</p>
                <ul className="info-list">
                  <li><span>🧺</span> Lavadora · <strong>4,00 €</strong> por vez</li>
                  <li><span>🍽️</span> Lavavajillas · <strong>3,00 €</strong> por vez</li>
                  <li><span>🧹</span> Limpieza del suelo · <strong>4,00 €</strong> por vez</li>
                </ul>
                <p className="muted small">Podrás cambiar precios, nombres, añadir o quitar tareas cuando quieras.</p>
              </div>
            </div>
          )}

          {step > 0 && (() => {
            const index = step - 1;
            const admin = admins[index]!;
            return (
              <div className="form-block">
                <p className="eyebrow">Paso {step + 1} de 3</p>
                <h2 className="block-title">{index === 0 ? 'Primer administrador' : 'Segundo administrador'}</h2>
                <p className="muted small">Los administradores (por ejemplo, papá y mamá) ven todo, editan y crean las cuentas de los hijos.</p>
                <div className="field">
                  <span className="field-label">Avatar</span>
                  <EmojiPicker presets={AVATARS} value={admin.avatar} onChange={(avatar) => setAdmin(index, { avatar })} label="Avatar" />
                </div>
                <label className="field">
                  <span className="field-label">Nombre</span>
                  <input
                    className="field-input"
                    value={admin.name}
                    onChange={(e) => setAdmin(index, { name: e.target.value })}
                    placeholder={index === 0 ? 'Mamá' : 'Papá'}
                    maxLength={24}
                    autoFocus
                  />
                </label>
                <label className="field">
                  <span className="field-label">Contraseña (mínimo 8 caracteres)</span>
                  <input
                    className="field-input"
                    type="password"
                    value={admin.password}
                    onChange={(e) => setAdmin(index, { password: e.target.value })}
                    autoComplete="new-password"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Repite la contraseña</span>
                  <input
                    className="field-input"
                    type="password"
                    value={admin.confirm}
                    onChange={(e) => setAdmin(index, { confirm: e.target.value })}
                    autoComplete="new-password"
                  />
                </label>
                <div className="field">
                  <span className="field-label">Color</span>
                  <ColorPicker value={admin.color} onChange={(color) => setAdmin(index, { color })} />
                </div>
              </div>
            );
          })()}

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="btn-row">
            {step > 0 && (
              <button type="button" className="btn btn-secondary" onClick={() => { setError(''); setStep((s) => s - 1); }}>
                Atrás
              </button>
            )}
            {step < 2 ? (
              <button type="button" className="btn btn-primary btn-grow" onClick={next}>Siguiente</button>
            ) : (
              <button type="submit" className="btn btn-primary btn-grow" disabled={busy}>
                {busy ? 'Creando…' : 'Crear familia'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
