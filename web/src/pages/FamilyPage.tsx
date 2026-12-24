import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useAuth, useToast } from '../state';
import {
  Avatar, ColorPicker, ConfirmSheet, EmojiPicker, EmptyState, PageHeader, Sheet, Spinner, Toggle,
} from '../components/ui';
import { Icon } from '../components/icons';
import { formatFullDate } from '../format';
import { AVATARS_ADMIN, AVATARS_CHILD } from '../avatars';
import type { FamilyUser, Role } from '../types';

interface Draft {
  id?: number;
  role: Role;
  name: string;
  color: string;
  avatar: string;
  pin: string;
  password: string;
  active: boolean;
  earns: boolean;
}

const NEW_COLORS = ['#0A84FF', '#34C759', '#FF9F0A', '#FF375F', '#BF5AF2', '#5AC8FA', '#FF6482', '#64D2FF'];

export default function FamilyPage() {
  const { user, refreshAccounts } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<FamilyUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<FamilyUser | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await api<FamilyUser[]>('/users'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate(role: Role) {
    setFormError('');
    const index = users.length;
    setDraft({
      role,
      name: '',
      color: NEW_COLORS[index % NEW_COLORS.length]!,
      avatar: role === 'child' ? '🙂' : '👤',
      pin: '',
      password: '',
      active: true,
      earns: false,
    });
  }

  function openEdit(u: FamilyUser) {
    setFormError('');
    setDraft({
      id: u.id,
      role: u.role,
      name: u.name,
      color: u.color,
      avatar: u.avatar,
      pin: '',
      password: '',
      active: u.active,
      earns: u.earns,
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) { setFormError('Escribe un nombre'); return; }
    if (draft.role === 'child') {
      if (!draft.id && !/^\d{4}$/.test(draft.pin)) { setFormError('El PIN debe tener exactamente 4 números'); return; }
      if (draft.id && draft.pin && !/^\d{4}$/.test(draft.pin)) { setFormError('El PIN debe tener exactamente 4 números'); return; }
    } else if (draft.password && draft.password.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres'); return;
    } else if (!draft.id && (!draft.password || draft.password.length < 8)) {
      setFormError('La contraseña debe tener al menos 8 caracteres'); return;
    }

    setBusy(true);
    setFormError('');
    try {
      if (draft.id) {
        const body: Record<string, unknown> = {
          name: draft.name.trim(),
          color: draft.color,
          avatar: draft.avatar,
          active: draft.active,
        };
        if (draft.role === 'child' && draft.pin) body.pin = draft.pin;
        if (draft.role === 'admin') {
          if (draft.password) body.password = draft.password;
          body.earns = draft.earns;
        }
        await api(`/users/${draft.id}`, { method: 'PATCH', body });
        toast('Cuenta actualizada');
      } else {
        const body: Record<string, unknown> = {
          name: draft.name.trim(),
          role: draft.role,
          color: draft.color,
          avatar: draft.avatar,
        };
        if (draft.role === 'child') body.pin = draft.pin;
        else {
          body.password = draft.password;
          body.earns = draft.earns;
        }
        await api('/users', { method: 'POST', body });
        toast(draft.role === 'child' ? 'Hijo/a añadido' : 'Administrador/a añadido');
      }
      setDraft(null);
      await load();
      await refreshAccounts();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api(`/users/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      setDraft(null);
      toast('Cuenta eliminada');
      await load();
      await refreshAccounts();
    } catch (err) {
      setToDelete(null);
      setFormError(errorMessage(err));
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const editingSelf = !!draft?.id && draft.id === user?.id;
  const avatars = draft?.role === 'admin' ? AVATARS_ADMIN : AVATARS_CHILD;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Administración"
        title="Familia"
        subtitle="Dos administradores y una cuenta para cada hijo o hija."
        right={
          <div className="head-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openCreate('admin')}>
              <Icon name="plus" size={17} /> Admin
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openCreate('child')}>
              <Icon name="plus" size={17} /> Hijo/a
            </button>
          </div>
        }
      />

      {loading && users.length === 0 && <Spinner label="Cargando…" />}
      {error && users.length === 0 && (
        <EmptyState icon="wifiOff" title="No se ha podido cargar la familia" text={error}>
          <button type="button" className="btn btn-primary" onClick={load}>Reintentar</button>
        </EmptyState>
      )}

      {(['child', 'admin'] as Role[]).map((role) => {
        const list = users.filter((u) => u.role === role);
        if (list.length === 0) return null;
        return (
          <section key={role}>
            <div className="section-head">
              <h2 className="section-title">{role === 'child' ? 'Hijos e hijas' : 'Administradores'}</h2>
              <span className="section-meta">{list.length}</span>
            </div>
            <div className="card list-card">
              {list.map((u) => (
                <button key={u.id} type="button" className={`list-row row-btn ${u.active ? '' : 'paused'}`} onClick={() => openEdit(u)}>
                  <Avatar name={u.name} color={u.color} avatar={u.avatar} size={44} />
                  <div className="row-main">
                    <span className="row-title">{u.name}{u.id === user?.id ? ' (tú)' : ''}</span>
                    <span className="row-sub">
                      {u.role === 'child'
                        ? 'Hijo/a · entra con PIN'
                        : `Administrador/a · entra con contraseña${u.earns ? ' · también gana propinas' : ''}`}
                      {u.active ? '' : ' · desactivado'}
                    </span>
                  </div>
                  <Icon name="chevronRight" size={18} className="row-chevron" />
                </button>
              ))}
            </div>
          </section>
        );
      })}

      <p className="hint">Los hijos ven las tareas y lo que gana cada uno. Pueden marcar sus propias tareas; los administradores pueden editar todo. Si un administrador activa «También gana propinas», aparece en Hoy como uno más y lo que gane se suma a su saldo (Dinero y Metas).</p>

      <Sheet
        open={!!draft}
        onClose={() => { if (!busy) setDraft(null); }}
        title={draft ? (draft.id ? `Editar a ${draft.name || 'la cuenta'}` : draft.role === 'child' ? 'Nuevo hijo o hija' : 'Nuevo administrador/a') : ''}
        footer={draft ? (
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)} disabled={busy}>Cancelar</button>
            <button type="submit" form="member-form" className="btn btn-primary btn-grow" disabled={busy}>
              {busy ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear cuenta'}
            </button>
          </div>
        ) : undefined}
      >
        {draft && (
          <form id="member-form" onSubmit={submit} className="form-block">
            <div className="field">
              <span className="field-label">Avatar</span>
              <EmojiPicker presets={avatars} value={draft.avatar} onChange={(avatar) => setDraft({ ...draft, avatar })} label="Avatar" />
            </div>
            <label className="field">
              <span className="field-label">Nombre</span>
              <input className="field-input" value={draft.name} maxLength={24} placeholder={draft.role === 'child' ? 'Nombre del hijo o hija' : 'Nombre'} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
            </label>
            <div className="field">
              <span className="field-label">Color</span>
              <ColorPicker value={draft.color} onChange={(color) => setDraft({ ...draft, color })} />
            </div>

            {draft.role === 'child' ? (
              <label className="field">
                <span className="field-label">{draft.id ? 'Nuevo PIN (4 números, opcional)' : 'PIN de 4 números'}</span>
                <input
                  className="field-input field-pin"
                  inputMode="numeric"
                  maxLength={4}
                  value={draft.pin}
                  placeholder={draft.id ? 'Dejar en blanco para no cambiarlo' : '1234'}
                  onChange={(e) => setDraft({ ...draft, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                  autoComplete="off"
                />
                {draft.id && <span className="field-hint">Con este PIN entra el hijo o hija. Se puede cambiar cuando quieras.</span>}
              </label>
            ) : (
              <label className="field">
                <span className="field-label">{draft.id ? 'Nueva contraseña (opcional)' : 'Contraseña (mínimo 8 caracteres)'}</span>
                <input
                  className="field-input"
                  type="password"
                  value={draft.password}
                  placeholder={draft.id ? 'Dejar en blanco para no cambiarla' : ''}
                  onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                  autoComplete="new-password"
                />
              </label>
            )}

            {draft.role === 'admin' && (
              <div className="switch-row">
                <div>
                  <span className="row-title">También gana propinas</span>
                  <span className="row-sub">Aparece en Hoy como uno más: puede marcar tareas para sí y lo que gane se suma a su saldo, igual que el de los hijos (Dinero y Metas).</span>
                </div>
                <Toggle checked={draft.earns} onChange={(earns) => setDraft({ ...draft, earns })} label="También gana propinas" />
              </div>
            )}

            {draft.id && (
              <div className="switch-row">
                <div>
                  <span className="row-title">Cuenta activa</span>
                  <span className="row-sub">
                    {editingSelf ? 'No puedes desactivar tu propia cuenta.' : 'Si la desactivas, no podrá entrar hasta que la vuelvas a activar. Su historial se conserva.'}
                  </span>
                </div>
                <Toggle checked={draft.active} disabled={editingSelf} onChange={(active) => setDraft({ ...draft, active })} label="Cuenta activa" />
              </div>
            )}

            {formError && <p className="form-error" role="alert">{formError}</p>}

            {draft.id && !editingSelf && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-grow"
                onClick={() => { const target = users.find((u) => u.id === draft.id); if (target) setToDelete(target); }}
                disabled={busy}
              >
                <Icon name="trash" size={17} /> Eliminar cuenta
              </button>
            )}
            {draft.id && (
              <p className="muted small">Creada el {formatFullDate(users.find((u) => u.id === draft.id)?.createdAt.slice(0, 10) || '2000-01-01')}.</p>
            )}
          </form>
        )}
      </Sheet>

      <ConfirmSheet
        open={!!toDelete}
        title="¿Eliminar esta cuenta?"
        message={toDelete ? `Se eliminará la cuenta de ${toDelete.name}. Solo es posible si no tiene tareas, pagos ni metas. Si tiene historial, desactívala en lugar de eliminarla.` : ''}
        confirmLabel="Eliminar cuenta"
        danger
        busy={busy}
        onConfirm={confirmDelete}
        onClose={() => { if (!busy) setToDelete(null); }}
      />
    </div>
  );
}
