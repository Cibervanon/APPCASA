import {
  useCallback, useEffect, useMemo, useRef, useState, type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, errorMessage } from '../api';
import { useAuth, useToast } from '../state';
import { enqueue, flushQueue, loadHomeCache, newOpId, readQueue, saveHomeCache } from '../offline';
import { Avatar, EmptyState, PageHeader, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import {
  firstName, fmtCents, formatLongDateNoYear, formatShortDate, todayStr, withAlpha,
} from '../format';
import type { HomeChild, HomeData, TaskMeta, WeeklyStatus } from '../types';

const CHEER_OPTIONS = [
  { emoji: '👍', label: '¡Bien hecho!' },
  { emoji: '👏', label: '¡Bravo!' },
  { emoji: '❤️', label: '¡Te queremos!' },
  { emoji: '⭐', label: '¡Eres genial!' },
  { emoji: '💪', label: '¡Qué constancia!' },
  { emoji: '🎉', label: '¡A celebrarlo!' },
  { emoji: '🔥', label: '¡Menuda racha!' },
  { emoji: '🙌', label: '¡Gracias por ayudar!' },
];

export default function HomePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [date, setDate] = useState<string>(() => todayStr());
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  const [queued, setQueued] = useState(() => readQueue().length);
  const [selectedId, setSelectedId] = useState<number | null>(user?.role === 'child' ? user.id : null);
  const [onlyPending, setOnlyPending] = useState(false);
  const [expandedTasks, setExpandedTasks] = useState<Record<number, boolean>>({});
  const [cheerOpen, setCheerOpen] = useState(false);
  const [cheerEmoji, setCheerEmoji] = useState('👏');
  const [cheerBusy, setCheerBusy] = useState(false);

  const dataRef = useRef<HomeData | null>(null);
  dataRef.current = data;
  const dateRef = useRef(date);
  dateRef.current = date;
  const userRef = useRef(user);
  userRef.current = user;
  const applyRef = useRef<(childId: number, task: TaskMeta, delta: number) => void>(() => {});

  const load = useCallback(async (targetDate: string, quiet = false) => {
    try {
      const fresh = await api<HomeData>(`/home?date=${targetDate}`);
      if (dateRef.current !== targetDate) return;
      setData(fresh);
      saveHomeCache(fresh);
      setOffline(false);
      setError('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        const cached = loadHomeCache(targetDate);
        if (cached) { setData(cached); setOffline(true); }
        else if (!quiet) setError('No hay conexión con el servidor y no hay datos guardados de hoy.');
      } else if (!quiet) {
        setError(errorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading((prev) => (dataRef.current ? prev : true));
    load(date);
  }, [date, load]);

  // Cambio de día automático si la app queda abierta.
  useEffect(() => {
    const check = () => {
      const t = todayStr();
      if (t !== dateRef.current) setDate(t);
    };
    const timer = window.setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

  // Conexión: al volver, enviar cola y recargar.
  useEffect(() => {
    const onQueue = () => setQueued(readQueue().length);
    const onOffline = () => setOffline(true);
    const onOnline = () => {
      setOffline(false);
      flushQueue()
        .then((sent) => {
          if (sent > 0) {
            toast(sent === 1 ? '1 cambio pendiente enviado' : `${sent} cambios pendientes enviados`);
            load(dateRef.current, true);
          }
          setQueued(readQueue().length);
        })
        .catch(() => {});
    };
    window.addEventListener('casa:queue', onQueue);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('casa:queue', onQueue);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [load, toast]);

  // Si hay cola pendiente y ya hay conexión, enviarla al abrir.
  useEffect(() => {
    if (navigator.onLine && readQueue().length > 0) window.dispatchEvent(new Event('online'));
  }, []);

  // Mantener una persona seleccionada válida.
  useEffect(() => {
    if (!data) return;
    const exists = selectedId !== null && data.children.some((c) => c.id === selectedId);
    if (exists) return;
    const own = user && data.children.find((c) => c.id === user.id);
    setSelectedId(own ? own.id : data.children[0]?.id ?? null);
  }, [data, selectedId, user]);

  const applyDelta = useCallback(async (childId: number, task: TaskMeta, delta: number) => {
    const current = dataRef.current;
    const me = userRef.current;
    if (!current || !me) return;
    if (current.monthClosed) { toast('El mes está cerrado. Un administrador puede reabrirlo en Mes.'); return; }
    const child = current.children.find((c) => c.id === childId);
    if (!child) return;
    const before = child.counts[task.id] || 0;
    const next = Math.max(0, Math.min(20, before + delta));
    const realDelta = next - before;
    if (realDelta === 0) return;

    setData((prev) => {
      if (!prev) return prev;
      const updated: HomeData = {
        ...prev,
        children: prev.children.map((c) => c.id !== childId ? c : {
          ...c,
          counts: { ...c.counts, [task.id]: next },
          totalCents: c.totalCents + realDelta * task.rateCents,
          totalCount: c.totalCount + realDelta,
          monthCents: c.monthCents + realDelta * task.rateCents,
          balanceCents: c.balanceCents + realDelta * task.rateCents,
          totalHistorical: c.totalHistorical + realDelta,
        }),
      };
      saveHomeCache(updated);
      return updated;
    });

    const op = {
      opId: newOpId(),
      taskId: task.id,
      date: dateRef.current,
      delta: realDelta,
      ...(me.role === 'admin' ? { userId: childId } : {}),
    };

    try {
      if (!navigator.onLine) throw new ApiError(0, 'Sin conexión');
      await api('/entries/increment', { method: 'POST', body: op });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        enqueue(op);
        setQueued(readQueue().length);
        setOffline(true);
      } else {
        toast(errorMessage(err));
        load(dateRef.current, true);
        return;
      }
    }

    const label = me.role === 'admin' && child.id !== me.id ? ` · ${firstName(child.name)}` : '';
    toast(realDelta > 0 ? `${task.name} +1${label}` : `${task.name} −1${label}`, {
      actionLabel: 'Deshacer',
      onAction: () => applyRef.current(childId, task, -realDelta),
    });
  }, [load, toast]);

  applyRef.current = (childId, task, delta) => { void applyDelta(childId, task, delta); };

  async function toggleSubtask(childId: number, task: TaskMeta, subtask: string, done: boolean) {
    const current = dataRef.current;
    const me = userRef.current;
    if (!current || !me) return;
    if (current.monthClosed) { toast('El mes está cerrado.'); return; }
    try {
      const res = await api<{ subtasksDone: string[]; count: number; completed: boolean }>('/entries/subtask', {
        method: 'POST',
        body: { taskId: task.id, date: dateRef.current, subtask, done, ...(me.role === 'admin' ? { userId: childId } : {}) },
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          children: prev.children.map((c) => {
            if (c.id !== childId) return c;
            const prevCount = c.counts[task.id] || 0;
            const deltaCount = res.count - prevCount;
            return {
              ...c,
              counts: { ...c.counts, [task.id]: res.count },
              subtasksDone: { ...c.subtasksDone, [task.id]: res.subtasksDone },
              totalCents: c.totalCents + deltaCount * task.rateCents,
              totalCount: c.totalCount + deltaCount,
              monthCents: c.monthCents + deltaCount * task.rateCents,
              balanceCents: c.balanceCents + deltaCount * task.rateCents,
              totalHistorical: c.totalHistorical + deltaCount,
            };
          }),
        };
      });
      if (res.completed) toast(`¡«${task.name}» completada!`);
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  async function setWeeklyReview(childId: number, task: TaskMeta, nextStatus: WeeklyStatus) {
    const current = dataRef.current;
    if (!current) return;
    if (current.weeklyMonthClosed) { toast('El mes del domingo de esta semana está cerrado.'); return; }
    try {
      await api('/entries/weekly', {
        method: 'POST',
        body: { userId: childId, taskId: task.id, weekStart: current.weekStart, status: nextStatus },
      });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          children: prev.children.map((c) => c.id !== childId ? c : {
            ...c,
            weeklyStatus: { ...c.weeklyStatus, [task.id]: nextStatus },
          }),
        };
      });
      toast(nextStatus === 'done' ? `«${task.name}» cumplida ✓` : nextStatus === 'missed' ? 'Marcada como no cumplida' : 'Vuelve a pendiente');
      load(dateRef.current, true);
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  async function dismissCheers() {
    if (!data?.unreadCheers?.length) return;
    const ids = data.unreadCheers.map((c) => c.id);
    setData((prev) => (prev ? { ...prev, unreadCheers: [] } : prev));
    try { await api('/cheers/seen', { method: 'POST', body: { ids } }); } catch { /* ignorar */ }
  }

  async function sendCheer() {
    if (!selected) return;
    const choice = CHEER_OPTIONS.find((o) => o.emoji === cheerEmoji) || CHEER_OPTIONS[0]!;
    setCheerBusy(true);
    try {
      await api('/cheers', { method: 'POST', body: { toUserId: selected.id, emoji: choice.emoji, label: choice.label } });
      setCheerOpen(false);
      toast(`Ánimo enviado a ${firstName(selected.name)} ${choice.emoji}`);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setCheerBusy(false);
    }
  }

  const selected: HomeChild | undefined = useMemo(
    () => data?.children.find((c) => c.id === selectedId) ?? data?.children[0],
    [data, selectedId],
  );

  const header = (
    <PageHeader
      eyebrow={data ? formatLongDateNoYear(data.date) : 'Hoy'}
      title={!user ? 'Hoy' : user.role === 'child' && selected?.id === user.id ? `Hola, ${firstName(user.name)}` : (selected ? selected.name : 'Hoy')}
      right={user ? (
        <Link to="/ajustes" className="avatar-link" aria-label="Ajustes">
          <Avatar name={user.name} color={user.color} avatar={user.avatar} size={44} />
        </Link>
      ) : undefined}
    />
  );

  if (loading && !data) {
    return <div className="page">{header}<Spinner label="Cargando…" /></div>;
  }

  if (error && !data) {
    return (
      <div className="page">
        {header}
        <EmptyState icon="wifiOff" title="Sin conexión" text={error}>
          <button type="button" className="btn btn-primary" onClick={() => { setLoading(true); load(date); }}>Reintentar</button>
        </EmptyState>
      </div>
    );
  }

  if (!data) return <div className="page">{header}</div>;

  if (data.children.length === 0) {
    return (
      <div className="page">
        {header}
        <EmptyState
          icon="people"
          title="Todavía no hay hijos"
          text={user?.role === 'admin' ? 'Crea una cuenta para cada hijo o hija y podréis empezar a repartir tareas.' : 'Pide a un administrador que cree tu cuenta.'}
        >
          {user?.role === 'admin' && <Link className="btn btn-primary" to="/familia">Ir a Familia</Link>}
        </EmptyState>
      </div>
    );
  }

  const canMark = !!user && (user.role === 'admin' || selected?.id === user.id) && !data.monthClosed;
  const isOwnView = !!user && selected?.id === user.id;
  const doneTasks = selected ? data.tasks.filter((t) => (selected.counts[t.id] || 0) > 0).length : 0;
  const visibleTasks = selected && onlyPending
    ? data.tasks.filter((t) => (selected.counts[t.id] || 0) === 0)
    : data.tasks;
  const others = data.children.filter((c) => c.id !== selected?.id);

  return (
    <div className="page">
      {header}

      {offline && (
        <div className="banner offline" role="status">
          <Icon name="wifiOff" size={18} />
          <span>Sin conexión. Puedes marcar igualmente; se enviará al volver.{queued > 0 ? ` (${queued} pendiente${queued === 1 ? '' : 's'})` : ''}</span>
        </div>
      )}
      {data.vacation.active && (
        <div className="banner vacation">
          <span aria-hidden="true">🏖️</span>
          <span>Modo vacaciones activo hasta el {formatShortDate(data.vacation.to)}. Las rachas y los recordatorios están en pausa.</span>
        </div>
      )}
      {data.monthClosed && (
        <div className="banner locked">
          <Icon name="lock" size={18} />
          <span>El mes está cerrado: no se pueden marcar tareas. Un administrador puede reabrirlo desde Mes.</span>
        </div>
      )}

      {data.unreadCheers && data.unreadCheers.length > 0 && (
        <div className="cheer-banner" role="status">
          <span className="cheer-banner-emoji" aria-hidden="true">{data.unreadCheers[0]!.emoji}</span>
          <div className="cheer-banner-body">
            <strong>{data.unreadCheers[0]!.fromName} te envía ánimo</strong>
            <span>{data.unreadCheers[0]!.label || '¡Sigue así, lo estás haciendo genial!'}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={dismissCheers}>¡Genial!</button>
        </div>
      )}

      {data.children.length > 1 && (
        <div className="chips" role="tablist" aria-label="Elegir persona">
          {data.children.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === selected?.id}
              className={`chip-person ${c.id === selected?.id ? 'active' : ''}`}
              style={{ '--accent': c.color } as CSSProperties}
              onClick={() => setSelectedId(c.id)}
            >
              <Avatar name={c.name} color={c.color} avatar={c.avatar} size={26} />
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <>
          <section className="hero" style={{ '--accent': selected.color } as CSSProperties}>
            <div className="hero-top">
              <span className="hero-label">{isOwnView ? 'Hoy' : `Hoy · ${selected.name}`}</span>
              {selected.streak.current > 0 && (
                <span className="hero-chip"><Icon name="flame" size={14} /> {selected.streak.current} {selected.streak.current === 1 ? 'día' : 'días'}</span>
              )}
            </div>
            <div className="hero-amount">{fmtCents(selected.totalCents)}</div>
            <p className="hero-sub">
              {selected.totalCount === 0
                ? (data.tasks.length ? 'Aún no hay tareas marcadas hoy' : 'No hay tareas activas')
                : `${doneTasks} de ${data.tasks.length} tareas · ${selected.totalCount} ${selected.totalCount === 1 ? 'vez' : 'veces'}`}
            </p>
            {data.tasks.length > 0 && (
              <div className="hero-progress" aria-label={`Progreso de hoy: ${Math.round((doneTasks / data.tasks.length) * 100)}%`}>
                <div className="hero-progress-track">
                  <span style={{ width: `${Math.round((doneTasks / data.tasks.length) * 100)}%` }} />
                </div>
                <span className="hero-progress-label">{Math.round((doneTasks / data.tasks.length) * 100)}%</span>
              </div>
            )}
            <div className="hero-stats">
              <div><span>Este mes</span><strong>{fmtCents(selected.monthCents)}</strong></div>
              <div><span>Saldo</span><strong>{fmtCents(selected.balanceCents)}</strong></div>
              <div><span>Racha</span><strong>{selected.streak.current} d</strong></div>
            </div>
          </section>

          <div className="quick-actions" aria-label="Acciones rápidas">
            <button
              type="button"
              className={`quick-btn ${onlyPending ? 'active' : ''}`}
              onClick={() => setOnlyPending((v) => !v)}
            >
              <Icon name="check" size={15} />
              <span>{onlyPending ? 'Ver todas' : 'Solo pendientes'}</span>
            </button>
            {user?.role === 'admin' && selected.id !== user.id && (
              <button type="button" className="quick-btn" onClick={() => setCheerOpen(true)}>
                <span aria-hidden="true">👏</span>
                <span>Enviar ánimo</span>
              </button>
            )}
            {user?.role === 'admin' && (
              <Link to="/tareas" className="quick-btn">
                <Icon name="checklist" size={15} />
                <span>Tareas</span>
              </Link>
            )}
            <Link to="/mes" className="quick-btn">
              <Icon name="calendar" size={15} />
              <span>Mapa del mes</span>
            </Link>
          </div>

          {!canMark && !data.monthClosed && (
            <p className="read-note">Solo {selected.name} puede marcar sus tareas. Los administradores también pueden editarlas.</p>
          )}

          <section aria-label="Tareas de hoy">
            <div className="section-head">
              <h2 className="section-title">Tareas de hoy</h2>
              <span className="section-meta">{data.tasks.length ? `${doneTasks} de ${data.tasks.length}` : ''}</span>
            </div>

            {data.tasks.length === 0 ? (
              <EmptyState icon="checklist" title="No hay tareas activas" text="Un administrador puede añadir o activar tareas.">
                {user?.role === 'admin' && <Link className="btn btn-primary" to="/tareas">Gestionar tareas</Link>}
              </EmptyState>
            ) : visibleTasks.length === 0 ? (
              <div className="card empty-card">
                <span className="empty-card-icon" aria-hidden="true">🎉</span>
                <p className="empty-card-title">¡Todo hecho por hoy!</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOnlyPending(false)}>Ver todas las tareas</button>
              </div>
            ) : (
              <div className="task-list">
                {visibleTasks.map((task) => {
                  const count = selected.counts[task.id] || 0;
                  const note = selected.notes[task.id];
                  const isSpecial = task.frequency === 'special';
                  const subtasks = task.subtasks || [];
                  const hasSubtasks = subtasks.length > 0;
                  const doneSubs = selected.subtasksDone?.[task.id] || [];
                  const isExpanded = !!expandedTasks[task.id] || (hasSubtasks && doneSubs.length > 0 && count === 0);
                  return (
                    <div key={task.id} className="task-card-wrap">
                      <div
                        className={`task-card ${count > 0 ? 'done' : ''} ${isSpecial ? 'special' : ''}`}
                        style={{ '--accent': selected.color, '--tint': withAlpha(selected.color, 0.09) } as CSSProperties}
                      >
                        <div className="task-icon" aria-hidden="true">{task.icon}</div>
                        <div className="task-info">
                          <div className="task-name">
                            {task.name}
                            {isSpecial && <span className="task-badge special">Especial</span>}
                          </div>
                          <div className="task-rate">
                            {fmtCents(task.rateCents)} por vez
                            {count > 0 && <> · <strong>+{fmtCents(count * task.rateCents)}</strong></>}
                            {note ? ` · ${note}` : ''}
                          </div>
                          {hasSubtasks && (
                            <button
                              type="button"
                              className="subtask-toggle"
                              onClick={() => setExpandedTasks((prev) => ({ ...prev, [task.id]: !isExpanded }))}
                            >
                              {doneSubs.length}/{subtasks.length} subtareas {isExpanded ? '▴' : '▾'}
                            </button>
                          )}
                        </div>
                        {canMark ? (
                          <div className="task-controls">
                            {count > 0 && (
                              <button
                                type="button"
                                className="step-btn"
                                onClick={() => applyDelta(selected.id, task, -1)}
                                aria-label={`Quitar una vez de ${task.name}`}
                              >
                                <Icon name="minus" size={18} />
                              </button>
                            )}
                            {count > 0 && <span className="task-count" aria-label={`${count} veces`}>{count}</span>}
                            <button
                              type="button"
                              className="step-btn plus"
                              onClick={() => applyDelta(selected.id, task, 1)}
                              aria-label={`Marcar ${task.name}`}
                              disabled={count >= 20}
                            >
                              <Icon name="plus" size={20} />
                            </button>
                          </div>
                        ) : (
                          <span className={`task-pill ${count > 0 ? 'done' : ''}`}>
                            {count > 0 ? `×${count}` : '—'}
                          </span>
                        )}
                      </div>
                      {hasSubtasks && isExpanded && (
                        <div className="subtask-list" style={{ '--accent': selected.color } as CSSProperties}>
                          {subtasks.map((st) => {
                            const checked = doneSubs.includes(st);
                            return (
                              <label key={st} className={`subtask-row ${checked ? 'done' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!canMark}
                                  onChange={(e) => toggleSubtask(selected.id, task, st, e.target.checked)}
                                />
                                <span>{st}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {canMark && data.tasks.length > 0 && (
              <p className="hint">Toca <strong>+</strong> una vez por cada vez que hagas la tarea. Si tiene subtareas, al marcar la última se completa sola.</p>
            )}
          </section>

          {data.weeklyTasks && data.weeklyTasks.length > 0 && (
            <section aria-label="Retos semanales">
              <div className="section-head">
                <h2 className="section-title">Retos semanales</h2>
                <span className="section-meta">Se pagan el dom. {formatShortDate(data.sundayDate)}</span>
              </div>
              <div className="task-list">
                {data.weeklyTasks.map((task) => {
                  const status: WeeklyStatus = selected.weeklyStatus?.[task.id] || 'pending';
                  const isAdmin = user?.role === 'admin';
                  return (
                    <div key={task.id} className={`weekly-card status-${status}`}>
                      <div className="task-icon" aria-hidden="true">{task.icon}</div>
                      <div className="task-info">
                        <div className="task-name">{task.name}</div>
                        <div className="task-rate">{fmtCents(task.rateCents)} si se cumple</div>
                      </div>
                      {isAdmin && !data.weeklyMonthClosed ? (
                        <div className="weekly-actions" role="group" aria-label={`Revisar ${task.name}`}>
                          <button
                            type="button"
                            className={`weekly-btn ok ${status === 'done' ? 'active' : ''}`}
                            onClick={() => setWeeklyReview(selected.id, task, status === 'done' ? 'pending' : 'done')}
                            aria-label={`Marcar ${task.name} como cumplida`}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className={`weekly-btn no ${status === 'missed' ? 'active' : ''}`}
                            onClick={() => setWeeklyReview(selected.id, task, status === 'missed' ? 'pending' : 'missed')}
                            aria-label={`Marcar ${task.name} como no cumplida`}
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <span className={`weekly-pill ${status}`}>
                          {status === 'done' ? 'Cumplida' : status === 'missed' ? 'No cumplida' : 'Pendiente'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {others.length > 0 && (
            <section aria-label="Otros hoy">
              <div className="section-head"><h2 className="section-title">También hoy</h2></div>
              <div className="card list-card">
                {others.map((c) => (
                  <button key={c.id} type="button" className="list-row row-btn" onClick={() => setSelectedId(c.id)}>
                    <Avatar name={c.name} color={c.color} avatar={c.avatar} size={38} />
                    <div className="row-main">
                      <span className="row-title">{c.name}</span>
                      <span className="row-sub">{c.totalCount === 0 ? 'Sin tareas todavía' : `${c.totalCount} ${c.totalCount === 1 ? 'vez' : 'veces'}`}</span>
                    </div>
                    <span className="row-value">{fmtCents(c.totalCents)}</span>
                    <Icon name="chevronRight" size={18} className="row-chevron" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Sheet
        open={cheerOpen}
        onClose={() => { if (!cheerBusy) setCheerOpen(false); }}
        title={selected ? `Enviar ánimo a ${firstName(selected.name)}` : 'Enviar ánimo'}
        subtitle="Le aparecerá un aviso bonito en su pantalla de Hoy."
        footer={(
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setCheerOpen(false)} disabled={cheerBusy}>Cancelar</button>
            <button type="button" className="btn btn-primary btn-grow" onClick={sendCheer} disabled={cheerBusy}>
              {cheerBusy ? 'Enviando…' : `Enviar ${cheerEmoji}`}
            </button>
          </div>
        )}
      >
        <div className="cheer-grid">
          {CHEER_OPTIONS.map((opt) => (
            <button
              key={opt.emoji}
              type="button"
              className={`cheer-choice ${cheerEmoji === opt.emoji ? 'active' : ''}`}
              onClick={() => setCheerEmoji(opt.emoji)}
            >
              <span aria-hidden="true">{opt.emoji}</span>
              <span>{opt.label.replace(/^¡|!$/g, '')}</span>
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
