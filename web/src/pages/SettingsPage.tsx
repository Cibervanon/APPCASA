import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, apiDownload, errorMessage } from '../api';
import {
  APP_VERSION, BUILD_ID, useAuth, useTheme, useToast, useUpdate, type ThemeMode,
} from '../state';
import {
  Avatar, ColorPicker, COLORS, EmojiPicker, EmptyState, PageHeader, Segmented, Sheet, Spinner, Toggle,
} from '../components/ui';
import { Icon } from '../components/icons';
import {
  canInstallDirectly, isIOS, isPushSubscribed, isStandalone, promptInstall, pushSupported,
  subscribeToPush, unsubscribeFromPush,
} from '../pwa';
import { fmtCents, formatIsoDateTime, monthLabel, todayStr } from '../format';
import { AVATARS_PERSONAL } from '../avatars';
import type { AuditRow, NotifyPrefs, SettingsData, User } from '../types';

export default function SettingsPage() {
  const { user, settings, refreshSettings, refreshAccounts, updateUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { updateReady, applying, checking, status, checkForUpdates, applyUpdate } = useUpdate();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  const [installed, setInstalled] = useState(isStandalone());
  const [installable, setInstallable] = useState(canInstallDirectly());
  const [installOpen, setInstallOpen] = useState(false);

  const [pushAvailable, setPushAvailable] = useState(pushSupported());
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [notifyPrefs, setNotifyPrefs] = useState<NotifyPrefs>({ reminder: true, special: true, cheer: true, weekly: true });

  const [a11yLarge, setA11yLarge] = useState(() => {
    try { return localStorage.getItem('appcasa_a11y_large') === '1'; } catch { return false; }
  });
  const [a11yContrast, setA11yContrast] = useState(() => {
    try { return localStorage.getItem('appcasa_a11y_contrast') === '1'; } catch { return false; }
  });

  const [familyName, setFamilyName] = useState('');
  const [vacFrom, setVacFrom] = useState('');
  const [vacTo, setVacTo] = useState('');
  const [exportMonth, setExportMonth] = useState(todayStr().slice(0, 7));
  const [busyAction, setBusyAction] = useState('');

  const [pwOpen, setPwOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileAvatar, setProfileAvatar] = useState('🙂');
  const [profileColor, setProfileColor] = useState('#0A84FF');
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);

  const [pinOpen, setPinOpen] = useState(false);
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNext, setPinNext] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  useEffect(() => {
    if (settings) {
      setFamilyName(settings.familyName);
      setVacFrom(settings.vacation.from);
      setVacTo(settings.vacation.to);
    }
  }, [settings]);

  useEffect(() => {
    const refresh = () => { setInstalled(isStandalone()); setInstallable(canInstallDirectly()); setPushAvailable(pushSupported()); };
    refresh();
    window.addEventListener('casa:installable', refresh);
    window.addEventListener('casa:installed', refresh);
    return () => {
      window.removeEventListener('casa:installable', refresh);
      window.removeEventListener('casa:installed', refresh);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    if (pushAvailable) isPushSubscribed().then(setPushOn).catch(() => {});
    api<NotifyPrefs>('/push/prefs').then(setNotifyPrefs).catch(() => {});
  }, [user, pushAvailable]);

  function toggleA11yLarge(next: boolean) {
    setA11yLarge(next);
    document.documentElement.classList.toggle('a11y-large', next);
    try { localStorage.setItem('appcasa_a11y_large', next ? '1' : '0'); } catch { /* ignorar */ }
  }

  function toggleA11yContrast(next: boolean) {
    setA11yContrast(next);
    document.documentElement.classList.toggle('a11y-contrast', next);
    try { localStorage.setItem('appcasa_a11y_contrast', next ? '1' : '0'); } catch { /* ignorar */ }
  }

  async function patchNotifyPref(key: keyof NotifyPrefs, value: boolean) {
    const prev = notifyPrefs;
    setNotifyPrefs({ ...notifyPrefs, [key]: value });
    try {
      const updated = await api<NotifyPrefs>('/push/prefs', { method: 'PATCH', body: { [key]: value } });
      setNotifyPrefs(updated);
    } catch (err) {
      setNotifyPrefs(prev);
      toast(errorMessage(err));
    }
  }

  async function patch(patchBody: Record<string, unknown>, okMsg?: string): Promise<SettingsData | null> {
    try {
      const res = await api<SettingsData>('/settings', { method: 'PATCH', body: patchBody });
      await refreshSettings();
      if (okMsg) toast(okMsg);
      return res;
    } catch (err) {
      toast(errorMessage(err));
      return null;
    }
  }

  async function handleInstall() {
    if (canInstallDirectly()) {
      const ok = await promptInstall();
      if (ok) { toast('Instalando AppCasa…'); setInstallable(false); }
      return;
    }
    setInstallOpen(true);
  }

  async function togglePush(next: boolean) {
    setPushBusy(true);
    try {
      if (next) { await subscribeToPush(); toast('Avisos activados'); } else { await unsubscribeFromPush(); toast('Avisos desactivados'); }
      setPushOn(next);
    } catch (err) {
      toast(errorMessage(err));
      setPushOn(await isPushSubscribed().catch(() => false));
    } finally {
      setPushBusy(false);
    }
  }

  async function testPush() {
    try {
      const res = await api<{ sent: number }>('/push/test', { method: 'POST' });
      toast(res.sent > 0 ? 'Notificación de prueba enviada' : 'No hay ningún dispositivo suscrito');
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  async function saveFamilyName() {
    const name = familyName.trim();
    if (!name) { toast('Escribe un nombre'); return; }
    setBusyAction('family');
    await patch({ familyName: name }, 'Nombre de familia guardado');
    setBusyAction('');
  }

  async function saveVacation() {
    setBusyAction('vacation');
    await patch({ vacationFrom: vacFrom, vacationTo: vacTo }, vacFrom && vacTo ? 'Vacaciones guardadas' : 'Vacaciones desactivadas');
    setBusyAction('');
  }

  async function clearVacation() {
    setBusyAction('vacation');
    const res = await patch({ vacationFrom: '', vacationTo: '' }, 'Modo vacaciones desactivado');
    if (res) { setVacFrom(''); setVacTo(''); }
    setBusyAction('');
  }

  async function runBackup() {
    setBusyAction('backup');
    try {
      const res = await api<{ file: string }>('/backup', { method: 'POST' });
      await refreshSettings();
      toast(`Copia guardada: ${res.file}`);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusyAction('');
    }
  }

  async function exportCsv() {
    const [y, m] = exportMonth.split('-').map(Number);
    if (!y || !m) { toast('Elige un mes'); return; }
    try {
      await apiDownload(`/export/csv?year=${y}&month=${m}`, `propinas-${y}-${String(m).padStart(2, '0')}.csv`);
      toast('CSV descargado');
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  function openPdf() {
    const [y, m] = exportMonth.split('-').map(Number);
    if (!y || !m) { toast('Elige un mes'); return; }
    navigate(`/imprimir?year=${y}&month=${m}`);
  }

  async function openAudit() {
    setAuditOpen(true);
    setAuditLoading(true);
    try {
      setAuditRows(await api<AuditRow[]>('/audit?limit=80'));
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setAuditLoading(false);
    }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    if (!pwCurrent) { setPwError('Escribe tu contraseña actual'); return; }
    if (pwNext.length < 8) { setPwError('La contraseña nueva debe tener al menos 8 caracteres'); return; }
    if (pwNext !== pwConfirm) { setPwError('Las contraseñas nuevas no coinciden'); return; }
    setPwBusy(true);
    setPwError('');
    try {
      await api('/auth/password', { method: 'POST', body: { current: pwCurrent, next: pwNext } });
      setPwOpen(false);
      setPwCurrent(''); setPwNext(''); setPwConfirm('');
      toast('Contraseña actualizada');
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  }

  function openProfile() {
    if (!user) return;
    setProfileError('');
    setProfileAvatar(user.avatar || '🙂');
    setProfileColor((user.color || '#0A84FF').toUpperCase());
    setProfileOpen(true);
  }

  function randomizeProfile() {
    const others = AVATARS_PERSONAL.filter((a) => a !== profileAvatar);
    setProfileAvatar(others[Math.floor(Math.random() * others.length)] || '🙂');
    const otherColors = COLORS.filter((c) => c !== profileColor);
    setProfileColor(otherColors[Math.floor(Math.random() * otherColors.length)] || '#0A84FF');
  }

  async function submitProfile(e: FormEvent) {
    e.preventDefault();
    if (!profileAvatar.trim()) { setProfileError('Elige un personaje'); return; }
    const cleanAvatar = profileAvatar.trim().slice(0, 12);
    setProfileBusy(true);
    setProfileError('');
    try {
      const res = await api<{ user: User }>('/auth/profile', { method: 'PATCH', body: { avatar: cleanAvatar, color: profileColor } });
      updateUser(res.user);
      await refreshAccounts();
      setProfileOpen(false);
      toast('Perfil actualizado');
    } catch (err) {
      setProfileError(errorMessage(err));
    } finally {
      setProfileBusy(false);
    }
  }

  function openPin() {
    setPinError(''); setPinCurrent(''); setPinNext(''); setPinConfirm('');
    setPinOpen(true);
  }

  async function submitPin(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinCurrent)) { setPinError('Escribe tu PIN actual de 4 números'); return; }
    if (!/^\d{4}$/.test(pinNext)) { setPinError('El PIN nuevo debe tener exactamente 4 números'); return; }
    if (pinNext === pinCurrent) { setPinError('El PIN nuevo debe ser distinto del actual'); return; }
    if (pinNext !== pinConfirm) { setPinError('Los dos PIN nuevos no coinciden'); return; }
    setPinBusy(true);
    setPinError('');
    try {
      await api('/auth/pin', { method: 'POST', body: { current: pinCurrent, next: pinNext } });
      setPinOpen(false);
      setPinCurrent(''); setPinNext(''); setPinConfirm('');
      toast('PIN actualizado');
    } catch (err) {
      setPinError(errorMessage(err));
    } finally {
      setPinBusy(false);
    }
  }

  async function doLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const updateText =
    status === 'checking' ? 'Buscando…'
      : status === 'uptodate' ? 'Estás al día.'
        : status === 'available' ? 'Hay una actualización disponible.'
          : status === 'error' ? 'No se ha podido comprobar. Revisa la conexión.'
            : 'Comprueba si hay una versión nueva publicada en tu NAS.';

  const vacationActiveToday = !!settings && !!settings.vacation.from && settings.vacation.from <= todayStr() && todayStr() <= settings.vacation.to;
  const insecure = window.isSecureContext === false;

  if (!user) return null;

  return (
    <div className="page">
      <PageHeader eyebrow="Ajustes" title="Configuración" />

      <button type="button" className="card profile-card profile-btn" onClick={openProfile} aria-label="Editar mi perfil">
        <Avatar name={user.name} color={user.color} avatar={user.avatar} size={58} />
        <div className="profile-main">
          <h2 className="profile-name">{user.name}</h2>
          <p className="profile-role">{user.role === 'admin' ? 'Administrador/a' : 'Hijo/a'}</p>
        </div>
        <span className="profile-edit">Editar <Icon name="chevronRight" size={16} /></span>
      </button>

      <div className="section-head"><h2 className="section-title">Apariencia y accesibilidad</h2></div>
      <div className="card pad-xs">
        <Segmented<ThemeMode>
          label="Tema"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: 'Claro' },
            { value: 'auto', label: 'Automático' },
            { value: 'dark', label: 'Oscuro' },
          ]}
        />
      </div>
      <div className="card list-card">
        <div className="list-row">
          <div className="row-main">
            <span className="row-title">Texto más grande</span>
            <span className="row-sub">Aumenta el tamaño de letra en este dispositivo.</span>
          </div>
          <Toggle checked={a11yLarge} onChange={toggleA11yLarge} label="Texto más grande" />
        </div>
        <div className="list-row">
          <div className="row-main">
            <span className="row-title">Alto contraste</span>
            <span className="row-sub">Textos y bordes más nítidos para leer mejor.</span>
          </div>
          <Toggle checked={a11yContrast} onChange={toggleA11yContrast} label="Alto contraste" />
        </div>
      </div>

      <div className="section-head"><h2 className="section-title">App</h2></div>
      <div className="card list-card">
        <div className="list-row">
          <span className="row-icon info"><Icon name="device" size={19} /></span>
          <div className="row-main">
            <span className="row-title">Instalar en el móvil</span>
            <span className="row-sub">
              {installed ? 'App instalada. Se abre a pantalla completa, como cualquier app.' : 'Se abre como una app, con su icono y a pantalla completa.'}
            </span>
          </div>
          {installed ? (
            <span className="pill ok"><Icon name="check" size={14} /> Instalada</span>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleInstall}>
              {installable ? 'Instalar' : 'Cómo instalar'}
            </button>
          )}
        </div>

        <div className="list-row">
          <span className="row-icon info"><Icon name="refresh" size={19} /></span>
          <div className="row-main">
            <span className="row-title">Buscar actualizaciones</span>
            <span className="row-sub">{updateText} · Versión {APP_VERSION}</span>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${updateReady ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { if (updateReady) applyUpdate(); else checkForUpdates(); }}
            disabled={checking || applying}
          >
            {applying ? 'Actualizando…' : checking ? 'Buscando…' : updateReady ? 'Actualizar ahora' : 'Buscar'}
          </button>
        </div>
      </div>
      {updateReady && (
        <div className="banner update" role="status">
          <Icon name="sparkles" size={18} />
          <span>Hay una versión nueva de AppCasa. Al actualizar, se recargan los archivos nuevos sin reinstalar nada.</span>
        </div>
      )}
      <p className="hint">
        Como la app se sirve desde tu NAS, todos usan la misma versión. Al abrirla se comprueba sola si hay cambios; el botón «Buscar» lo hace al momento. Compilación {BUILD_ID}.
      </p>

      <div className="section-head"><h2 className="section-title">Notificaciones</h2></div>
      {pushAvailable ? (
        <div className="card list-card">
          <div className="list-row">
            <span className="row-icon info"><Icon name="bell" size={19} /></span>
            <div className="row-main">
              <span className="row-title">Activar notificaciones en este dispositivo</span>
              <span className="row-sub">
                {pushOn ? 'Recibirás los avisos que tengas activados abajo.' : 'Actívalas para recibir avisos de tareas especiales, ánimos o recordatorios.'}
              </span>
            </div>
            <Toggle checked={pushOn} onChange={togglePush} disabled={pushBusy} label="Activar notificaciones" />
          </div>
          {pushOn && (
            <>
              <div className="list-row">
                <div className="row-main">
                  <span className="row-title">Tareas especiales</span>
                  <span className="row-sub">{isAdmin ? 'Avisarme cuando un hijo complete una tarea especial.' : 'Avisarme cuando se cree una tarea especial.'}</span>
                </div>
                <Toggle checked={notifyPrefs.special} onChange={(v) => patchNotifyPref('special', v)} label="Avisos de tareas especiales" />
              </div>
              {!isAdmin && (
                <>
                  <div className="list-row">
                    <div className="row-main">
                      <span className="row-title">Recordatorio diario</span>
                      <span className="row-sub">Si aún no has marcado nada a las {settings?.reminderTime || '20:00'}.</span>
                    </div>
                    <Toggle checked={notifyPrefs.reminder} onChange={(v) => patchNotifyPref('reminder', v)} label="Recordatorio diario" />
                  </div>
                  <div className="list-row">
                    <div className="row-main">
                      <span className="row-title">Ánimos de padres</span>
                      <span className="row-sub">Cuando un padre o madre te envíe un 👍 👏 ❤️.</span>
                    </div>
                    <Toggle checked={notifyPrefs.cheer} onChange={(v) => patchNotifyPref('cheer', v)} label="Avisos de ánimos" />
                  </div>
                </>
              )}
              <div className="list-row">
                <div className="row-main">
                  <span className="row-title">Tareas semanales</span>
                  <span className="row-sub">{isAdmin ? 'Recordatorio los domingos para revisar los retos semanales.' : 'Cuando revisen tu tarea semanal.'}</span>
                </div>
                <Toggle checked={notifyPrefs.weekly} onChange={(v) => patchNotifyPref('weekly', v)} label="Avisos de tareas semanales" />
              </div>
              <div className="list-row">
                <span className="row-icon info"><Icon name="sparkles" size={19} /></span>
                <div className="row-main">
                  <span className="row-title">Probar notificación</span>
                  <span className="row-sub">Envía un aviso de prueba a este dispositivo.</span>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={testPush}>Probar</button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="card pad-sm">
          <p className="muted small">
            Las notificaciones solo funcionan con HTTPS (por ejemplo, con Tailscale) y con la app instalada. En una dirección http normal el móvil no las permite. Todo lo demás funciona igual.
          </p>
        </div>
      )}

      {isAdmin && settings && (
        <>
          <div className="section-head"><h2 className="section-title">Administración</h2></div>
          <div className="card list-card">
            <Link to="/tareas" className="list-row row-btn">
              <span className="row-icon accent"><Icon name="checklist" size={19} /></span>
              <div className="row-main"><span className="row-title">Tareas y tarifas</span><span className="row-sub">Añadir, editar precios, pausar, ordenar o quitar tareas</span></div>
              <Icon name="chevronRight" size={18} className="row-chevron" />
            </Link>
            <Link to="/familia" className="list-row row-btn">
              <span className="row-icon accent"><Icon name="people" size={19} /></span>
              <div className="row-main"><span className="row-title">Familia</span><span className="row-sub">Cuentas de administradores e hijos, PIN y contraseñas</span></div>
              <Icon name="chevronRight" size={18} className="row-chevron" />
            </Link>
            <button type="button" className="list-row row-btn" onClick={openAudit}>
              <span className="row-icon accent"><Icon name="history" size={19} /></span>
              <div className="row-main"><span className="row-title">Registro de actividad</span><span className="row-sub">Quién marcó, editó, pagó o cambió algo</span></div>
              <Icon name="chevronRight" size={18} className="row-chevron" />
            </button>
          </div>

          <div className="section-head"><h2 className="section-title">Nombre de la familia</h2></div>
          <div className="card pad-sm">
            <div className="inline-form">
              <input className="field-input" value={familyName} maxLength={40} onChange={(e) => setFamilyName(e.target.value)} aria-label="Nombre de la familia" />
              <button type="button" className="btn btn-primary btn-sm" onClick={saveFamilyName} disabled={busyAction === 'family' || familyName.trim() === settings.familyName}>Guardar</button>
            </div>
          </div>

          <div className="section-head"><h2 className="section-title">Recordatorios</h2></div>
          <div className="card list-card">
            <div className="list-row">
              <span className="row-icon info"><Icon name="bell" size={19} /></span>
              <div className="row-main">
                <span className="row-title">Recordatorio diario</span>
                <span className="row-sub">Avisa a los hijos que aún no hayan marcado ninguna tarea. Solo llega a quien haya activado los avisos en su móvil.</span>
              </div>
              <Toggle
                checked={settings.remindersEnabled}
                onChange={(next) => patch({ remindersEnabled: next }, next ? 'Recordatorios activados' : 'Recordatorios desactivados')}
                label="Recordatorio diario"
              />
            </div>
            <div className="list-row">
              <span className="row-icon info"><Icon name="clock" size={19} /></span>
              <div className="row-main"><span className="row-title">Hora del recordatorio</span></div>
              <input
                className="field-input field-time"
                type="time"
                value={settings.reminderTime}
                disabled={!settings.remindersEnabled}
                onChange={(e) => patch({ reminderTime: e.target.value || '20:00' })}
                aria-label="Hora del recordatorio"
              />
            </div>
            <div className="list-row">
              <div className="row-main">
                <span className="row-title">Avisos de tareas especiales</span>
                <span className="row-sub">Notifica a los hijos al crear una tarea especial y a los padres cuando se completa.</span>
              </div>
              <Toggle
                checked={settings.specialNotifyEnabled}
                onChange={(next) => patch({ specialNotifyEnabled: next }, next ? 'Avisos de tareas especiales activados' : 'Avisos de tareas especiales desactivados')}
                label="Avisos de tareas especiales"
              />
            </div>
            <div className="list-row">
              <div className="row-main">
                <span className="row-title">Revisión semanal los domingos</span>
                <span className="row-sub">Recuerda a los administradores revisar las tareas semanales.</span>
              </div>
              <Toggle
                checked={settings.weeklyReminderEnabled}
                onChange={(next) => patch({ weeklyReminderEnabled: next }, next ? 'Aviso semanal activado' : 'Aviso semanal desactivado')}
                label="Revisión semanal los domingos"
              />
            </div>
            <div className="list-row">
              <span className="row-icon info"><Icon name="clock" size={19} /></span>
              <div className="row-main"><span className="row-title">Hora del aviso dominical</span></div>
              <input
                className="field-input field-time"
                type="time"
                value={settings.weeklyReminderTime}
                disabled={!settings.weeklyReminderEnabled}
                onChange={(e) => patch({ weeklyReminderTime: e.target.value || '19:00' })}
                aria-label="Hora del aviso dominical"
              />
            </div>
          </div>

          <div className="section-head"><h2 className="section-title">Modo vacaciones</h2></div>
          <div className="card pad-sm">
            <p className="muted small">
              Durante las vacaciones no se envían recordatorios y los días no rompen las rachas.
              {vacationActiveToday ? ' Ahora mismo está activo.' : ''}
            </p>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Desde</span>
                <input className="field-input" type="date" value={vacFrom} onChange={(e) => setVacFrom(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Hasta</span>
                <input className="field-input" type="date" value={vacTo} onChange={(e) => setVacTo(e.target.value)} />
              </label>
            </div>
            <div className="btn-row">
              {(settings.vacation.from || settings.vacation.to) && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearVacation} disabled={busyAction === 'vacation'}>Quitar</button>
              )}
              <button type="button" className="btn btn-primary btn-sm btn-grow" onClick={saveVacation} disabled={busyAction === 'vacation' || !vacFrom || !vacTo}>
                {busyAction === 'vacation' ? 'Guardando…' : 'Guardar vacaciones'}
              </button>
            </div>
          </div>

          <div className="section-head"><h2 className="section-title">Copias de seguridad</h2></div>
          <div className="card list-card">
            <div className="list-row">
              <span className="row-icon info"><Icon name="shield" size={19} /></span>
              <div className="row-main">
                <span className="row-title">Copia diaria automática</span>
                <span className="row-sub">
                  {settings.backup.lastDate
                    ? `Última copia: ${formatIsoDateTime(settings.backup.lastAt || '') || settings.backup.lastDate}. Se guardan las 14 últimas en la carpeta del NAS.`
                    : 'Aún no se ha hecho ninguna copia. Se hace sola cada noche.'}
                </span>
              </div>
              <Toggle
                checked={settings.backupsEnabled}
                onChange={(next) => patch({ backupsEnabled: next }, next ? 'Copias automáticas activadas' : 'Copias automáticas desactivadas')}
                label="Copia diaria automática"
              />
            </div>
            <div className="list-row">
              <span className="row-icon info"><Icon name="download" size={19} /></span>
              <div className="row-main"><span className="row-title">Hacer una copia ahora</span><span className="row-sub">Guarda la base de datos completa en la carpeta de copias.</span></div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={runBackup} disabled={busyAction === 'backup'}>
                {busyAction === 'backup' ? 'Copiando…' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="section-head"><h2 className="section-title">Exportar</h2></div>
          <div className="card pad-sm">
            <p className="muted small">Descarga el mes en CSV (se abre en Excel) o en PDF para imprimir.</p>
            <div className="inline-form">
              <input className="field-input" type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} aria-label="Mes a exportar" />
              <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}><Icon name="download" size={16} /> CSV</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={openPdf}><Icon name="printer" size={16} /> PDF</button>
            </div>
          </div>
        </>
      )}

      <div className="section-head"><h2 className="section-title">Cuenta</h2></div>
      <div className="card list-card">
        {isAdmin && (
          <button type="button" className="list-row row-btn" onClick={() => { setPwError(''); setPwCurrent(''); setPwNext(''); setPwConfirm(''); setPwOpen(true); }}>
            <span className="row-icon info"><Icon name="lock" size={19} /></span>
            <div className="row-main"><span className="row-title">Cambiar mi contraseña</span><span className="row-sub">Mínimo 8 caracteres</span></div>
            <Icon name="chevronRight" size={18} className="row-chevron" />
          </button>
        )}
        {user.role === 'child' && (
          <button type="button" className="list-row row-btn" onClick={openPin}>
            <span className="row-icon info"><Icon name="lock" size={19} /></span>
            <div className="row-main"><span className="row-title">Cambiar mi PIN</span><span className="row-sub">4 números · Solo tú y tus padres pueden cambiarlo</span></div>
            <Icon name="chevronRight" size={18} className="row-chevron" />
          </button>
        )}
        <button type="button" className="list-row row-btn" onClick={doLogout}>
          <span className="row-icon danger"><Icon name="logout" size={19} /></span>
          <div className="row-main"><span className="row-title danger-text">Cerrar sesión</span><span className="row-sub">Volver a la pantalla de acceso</span></div>
        </button>
      </div>

      <div className="section-head"><h2 className="section-title">Privacidad</h2></div>
      <div className="card priv-card">
        <div className="priv-head"><span className="row-icon success"><Icon name="shield" size={19} /></span><h3>Todo se queda en casa</h3></div>
        <ul className="info-list">
          <li>Cada dato se guarda solo en tu NAS de UGREEN. No hay servidores externos, anuncios ni rastreadores.</li>
          <li>Las contraseñas y los PIN se guardan cifrados (no se pueden leer desde la base de datos).</li>
          <li>La app no tiene registro público: solo entra quien tenga una cuenta creada por un administrador.</li>
          <li>Hay una copia de seguridad automática cada noche dentro del propio NAS.</li>
        </ul>
      </div>

      <p className="about-line">AppCasa {APP_VERSION} · Hecha para casa · Datos guardados en tu NAS</p>

      <Sheet
        open={pwOpen}
        onClose={() => { if (!pwBusy) setPwOpen(false); }}
        title="Cambiar contraseña"
        subtitle="Mínimo 8 caracteres. Se cerrarán las sesiones abiertas en otros dispositivos."
      >
        <form onSubmit={submitPassword} className="form-block">
          <label className="field">
            <span className="field-label">Contraseña actual</span>
            <input className="field-input" type="password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} autoComplete="current-password" autoFocus />
          </label>
          <label className="field">
            <span className="field-label">Contraseña nueva</span>
            <input className="field-input" type="password" value={pwNext} onChange={(e) => setPwNext(e.target.value)} autoComplete="new-password" />
          </label>
          <label className="field">
            <span className="field-label">Repite la contraseña nueva</span>
            <input className="field-input" type="password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} autoComplete="new-password" />
          </label>
          {pwError && <p className="form-error" role="alert">{pwError}</p>}
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setPwOpen(false)} disabled={pwBusy}>Cancelar</button>
            <button type="submit" className="btn btn-primary btn-grow" disabled={pwBusy}>{pwBusy ? 'Guardando…' : 'Cambiar contraseña'}</button>
          </div>
        </form>
      </Sheet>

      <Sheet
        open={profileOpen}
        onClose={() => { if (!profileBusy) setProfileOpen(false); }}
        title="Mi perfil"
        subtitle="Elige tu personaje y tu color. Se ven en la app y en la pantalla de entrada."
        footer={(
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setProfileOpen(false)} disabled={profileBusy}>Cancelar</button>
            <button type="submit" form="profile-form" className="btn btn-primary btn-grow" disabled={profileBusy}>
              {profileBusy ? 'Guardando…' : 'Guardar perfil'}
            </button>
          </div>
        )}
      >
        <form id="profile-form" onSubmit={submitProfile} className="form-block">
          <div className="profile-preview">
            <Avatar name={user.name} color={profileColor} avatar={profileAvatar} size={76} />
            <div>
              <div className="profile-preview-name">{user.name}</div>
              <div className="muted small">Así te verán en casa y al entrar.</div>
            </div>
          </div>
          <div className="field">
            <span className="field-label">Personaje</span>
            <EmojiPicker presets={AVATARS_PERSONAL} value={profileAvatar} onChange={setProfileAvatar} label="Personaje" />
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={randomizeProfile}>
            <Icon name="sparkles" size={16} /> Sorpréndeme
          </button>
          <div className="field">
            <span className="field-label">Color</span>
            <ColorPicker value={profileColor} onChange={setProfileColor} />
          </div>
          {profileError && <p className="form-error" role="alert">{profileError}</p>}
        </form>
      </Sheet>

      <Sheet
        open={pinOpen}
        onClose={() => { if (!pinBusy) setPinOpen(false); }}
        title="Cambiar mi PIN"
        subtitle="Tu PIN tiene 4 números. Se cerrarán las sesiones abiertas en otros dispositivos."
      >
        <form onSubmit={submitPin} className="form-block">
          <label className="field">
            <span className="field-label">PIN actual</span>
            <input
              className="field-input field-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pinCurrent}
              onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoComplete="current-password"
              autoFocus
            />
          </label>
          <label className="field">
            <span className="field-label">PIN nuevo</span>
            <input
              className="field-input field-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pinNext}
              onChange={(e) => setPinNext(e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoComplete="new-password"
            />
          </label>
          <label className="field">
            <span className="field-label">Repite el PIN nuevo</span>
            <input
              className="field-input field-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
              autoComplete="new-password"
            />
          </label>
          {pinError && <p className="form-error" role="alert">{pinError}</p>}
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setPinOpen(false)} disabled={pinBusy}>Cancelar</button>
            <button type="submit" className="btn btn-primary btn-grow" disabled={pinBusy}>{pinBusy ? 'Guardando…' : 'Cambiar PIN'}</button>
          </div>
        </form>
      </Sheet>

      <Sheet
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        title="Instalar AppCasa en el móvil"
        subtitle={isIOS() ? 'En iPhone se hace desde Safari' : 'Se hace desde el menú del navegador'}
      >
        {insecure && (
          <div className="info-box">
            <p className="info-box-title">Estás entrando por una dirección http://</p>
            <p className="muted small">
              Con <strong>http://</strong> el navegador solo deja crear un <strong>acceso directo</strong>, no instalar la app.
              Para que aparezca «Instalar aplicación», abre AppCasa con la dirección segura <strong>https://</strong> de Tailscale (gratis).
              En el manual de instalación del NAS está explicado paso a paso.
            </p>
          </div>
        )}
        {isIOS() ? (
          <ol className="steps-list">
            <li>Abre esta página en <strong>Safari</strong>.</li>
            <li>Toca el botón <strong>Compartir</strong> <span className="inline-icon"><Icon name="share" size={16} /></span> (el cuadrado con la flecha hacia arriba).</li>
            <li>Desliza y elige <strong>«Añadir a pantalla de inicio»</strong>.</li>
            <li>Comprueba que está activado <strong>«Abrir como app web»</strong> y toca <strong>Añadir</strong>.</li>
            <li>Abre AppCasa desde el nuevo icono de tu pantalla de inicio.</li>
          </ol>
        ) : insecure ? (
          <ol className="steps-list">
            <li>Abre esta página en <strong>Chrome</strong> y toca el menú <strong>⋮</strong> (tres puntos arriba a la derecha).</li>
            <li>Elige <strong>«Añadir a pantalla de inicio»</strong> y confirma. Se creará un acceso directo que se abre en el navegador.</li>
          </ol>
        ) : (
          <ol className="steps-list">
            <li>Abre esta página en <strong>Chrome</strong> o <strong>Edge</strong>.</li>
            <li>Toca el menú <strong>⋮</strong> (tres puntos arriba a la derecha).</li>
            <li>Elige <strong>«Instalar aplicación»</strong> (o <strong>«Añadir a pantalla de inicio → Instalar»</strong>).</li>
            <li>Confirma. AppCasa aparecerá como una app más.</li>
          </ol>
        )}
        {!insecure && (
          <div className="info-box">
            <p className="info-box-title">Para que funcione como app completa</p>
            <p className="muted small">
              Instalar, el modo sin conexión, el botón de actualizar y las notificaciones necesitan una dirección segura con <strong>HTTPS</strong>. Lo más fácil es usar Tailscale (gratis). En el manual de instalación del NAS está explicado paso a paso.
            </p>
          </div>
        )}
        <button type="button" className="btn btn-secondary btn-grow" onClick={() => setInstallOpen(false)}>Entendido</button>
      </Sheet>

      <Sheet open={auditOpen} onClose={() => setAuditOpen(false)} title="Registro de actividad" subtitle="Últimos 80 cambios" wide>
        {auditLoading ? (
          <Spinner label="Cargando…" />
        ) : auditRows.length === 0 ? (
          <EmptyState icon="history" title="Sin actividad" text="Aquí aparecerán los cambios que se hagan en la app." />
        ) : (
          <div className="audit-list">
            {auditRows.map((row) => (
              <div key={row.id} className="audit-row">
                <span className="audit-time">{formatIsoDateTime(row.createdAt)}</span>
                <span className="audit-summary">{row.summary}</span>
              </div>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}
