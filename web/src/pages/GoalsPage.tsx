import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useAuth, useToast } from '../state';
import {
  Avatar, ColorPicker, ConfirmSheet, EmojiPicker, EmptyState, PageHeader, Segmented, Sheet, Spinner,
} from '../components/ui';
import { Icon } from '../components/icons';
import { centsToInput, fmtCents, parseEuros } from '../format';
import type { Achievement, AchievementsData, Goal, GoalsData } from '../types';

const GOAL_ICONS = ['🚲', '🎮', '📱', '👟', '🎧', '⚽', '🧱', '🎸', '🎁', '🏀', '📚', '💰'];

interface GoalDraft {
  id?: number;
  userId: number | '';
  name: string;
  icon: string;
  target: string;
}

export default function GoalsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';
  const [goalsData, setGoalsData] = useState<GoalsData | null>(null);
  const [achData, setAchData] = useState<AchievementsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Goal | null>(null);
  const [achChildId, setAchChildId] = useState<number | null>(null);
  const [achFilter, setAchFilter] = useState<'all' | 'earned' | 'pending'>('all');
  const [selectedBadge, setSelectedBadge] = useState<Achievement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [goals, ach] = await Promise.all([
        api<GoalsData>('/goals'),
        api<AchievementsData>('/achievements'),
      ]);
      setGoalsData(goals);
      setAchData(ach);
      setAchChildId((prev) => {
        if (prev !== null && ach.children.some((c) => c.userId === prev)) return prev;
        const own = user ? ach.children.find((c) => c.userId === user.id) : undefined;
        return own?.userId ?? ach.children[0]?.userId ?? null;
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const childMap = useMemo(
    () => new Map((goalsData?.children ?? []).map((c) => [c.userId, c])),
    [goalsData],
  );

  function openCreate() {
    setFormError('');
    const defaultChild = isAdmin ? (goalsData?.children[0]?.userId ?? '') : (user?.id ?? '');
    setDraft({ userId: defaultChild, name: '', icon: '🎯', target: '' });
  }

  function openEdit(goal: Goal) {
    setFormError('');
    setDraft({ id: goal.id, userId: goal.userId, name: goal.name, icon: goal.icon, target: centsToInput(goal.targetCents) });
  }

  function canManage(goal: Goal): boolean {
    return isAdmin || goal.userId === user?.id;
  }

  async function submitGoal(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) { setFormError('Ponle un nombre a la meta'); return; }
    const cents = parseEuros(draft.target);
    if (cents === null || cents < 100) { setFormError('El importe debe ser de al menos 1 €'); return; }
    if (draft.userId === '') { setFormError('Elige para quién es la meta'); return; }
    setBusy(true);
    setFormError('');
    try {
      if (draft.id) {
        await api(`/goals/${draft.id}`, { method: 'PATCH', body: { name: draft.name.trim(), icon: draft.icon, targetCents: cents } });
        toast('Meta actualizada');
      } else {
        await api('/goals', { method: 'POST', body: { userId: draft.userId, name: draft.name.trim(), icon: draft.icon, targetCents: cents } });
        toast('Meta creada');
      }
      setDraft(null);
      await load();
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
      await api(`/goals/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      toast('Meta eliminada');
      await load();
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const selectedAch = achData?.children.find((c) => c.userId === achChildId) ?? achData?.children[0];

  return (
    <div className="page">
      <PageHeader
        eyebrow="Metas y logros"
        title="Tus metas"
        right={
          goalsData && goalsData.children.length > 0 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              <Icon name="plus" size={17} /> Meta
            </button>
          ) : undefined
        }
      />

      {loading && !goalsData && <Spinner label="Cargando…" />}
      {error && !goalsData && (
        <EmptyState icon="wifiOff" title="No se ha podido cargar" text={error}>
          <button type="button" className="btn btn-primary" onClick={load}>Reintentar</button>
        </EmptyState>
      )}

      {goalsData && goalsData.children.length === 0 && (
        <EmptyState icon="people" title="Sin hijos todavía" text="Cuando haya cuentas de hijos podrán crear sus metas de ahorro y conseguir logros." />
      )}

      {goalsData && goalsData.children.length > 0 && (
        <>
          <div className="section-head"><h2 className="section-title">Metas de ahorro</h2></div>
          {goalsData.goals.length === 0 ? (
            <div className="card empty-card">
              <span className="empty-card-icon" aria-hidden="true">🎯</span>
              <p className="empty-card-title">Todavía no hay metas</p>
              <p className="muted small">Crea una meta, por ejemplo «Una bici de 120 €», y mirad cómo crece la barra.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>Crear la primera meta</button>
            </div>
          ) : (
            <div className="goal-grid">
              {goalsData.goals.map((goal) => {
                const child = childMap.get(goal.userId);
                const balance = child?.balanceCents ?? 0;
                const progress = Math.max(0, Math.min(balance, goal.targetCents));
                const pct = Math.round((progress / goal.targetCents) * 100);
                const achieved = balance >= goal.targetCents;
                const remaining = Math.max(0, goal.targetCents - balance);
                return (
                  <article key={goal.id} className={`card goal-card ${achieved ? 'achieved' : ''}`} style={{ '--accent': child?.color || '#0A84FF' } as CSSProperties}>
                    <div className="goal-head">
                      <span className="goal-icon" aria-hidden="true">{goal.icon}</span>
                      <div className="goal-title-wrap">
                        <h3 className="goal-name">{goal.name}</h3>
                        <p className="goal-owner">
                          {child && <Avatar name={child.name} color={child.color} avatar={child.avatar} size={20} />}
                          <span>{child?.name || 'Persona'}</span>
                        </p>
                      </div>
                      {canManage(goal) && (
                        <div className="goal-actions">
                          <button type="button" className="icon-btn" aria-label={`Editar meta ${goal.name}`} onClick={() => openEdit(goal)}>
                            <Icon name="pencil" size={17} />
                          </button>
                          <button type="button" className="icon-btn danger" aria-label={`Eliminar meta ${goal.name}`} onClick={() => setToDelete(goal)}>
                            <Icon name="trash" size={17} />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Progreso de ${goal.name}`}>
                      <span style={{ width: `${pct}%`, background: child?.color || '#0A84FF' }} />
                    </div>
                    <div className="goal-foot">
                      <span><strong>{fmtCents(progress)}</strong> de {fmtCents(goal.targetCents)}</span>
                      <span className="goal-pct">{pct}%</span>
                    </div>
                    <p className={`goal-status ${achieved ? 'ok' : ''}`}>
                      {achieved ? '🎉 ¡Meta conseguida! Ya puedes pedir que te la paguen.' : `Faltan ${fmtCents(remaining)} según tu saldo pendiente.`}
                    </p>
                  </article>
                );
              })}
            </div>
          )}

          <p className="hint">El progreso usa el saldo pendiente de cobrar de cada persona (lo que ha ganado menos lo pagado). Si registras un pago, el saldo baja.</p>

          {achData && achData.children.length > 0 && selectedAch && (
            <section aria-label="Logros">
              <div className="section-head">
                <h2 className="section-title">Logros</h2>
                <span className="section-meta">{selectedAch.achievements.filter((a) => a.earned).length} de {selectedAch.achievements.length}</span>
              </div>

              {achData.children.length > 1 && (
                <div className="chips" role="tablist" aria-label="Elegir persona">
                  {achData.children.map((c) => (
                    <button
                      key={c.userId}
                      type="button"
                      role="tab"
                      aria-selected={c.userId === selectedAch.userId}
                      className={`chip-person ${c.userId === selectedAch.userId ? 'active' : ''}`}
                      style={{ '--accent': c.color } as CSSProperties}
                      onClick={() => setAchChildId(c.userId)}
                    >
                      <Avatar name={c.name} color={c.color} avatar={c.avatar} size={26} />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="card streak-card" style={{ '--accent': selectedAch.color } as CSSProperties}>
                <div className="streak-row">
                  <div className="streak-box">
                    <Icon name="flame" size={22} />
                    <strong>{selectedAch.streak.current}</strong>
                    <span>{selectedAch.streak.current === 1 ? 'día seguido' : 'días seguidos'}</span>
                  </div>
                  <div className="streak-box">
                    <Icon name="trophy" size={22} />
                    <strong>{selectedAch.streak.best}</strong>
                    <span>mejor racha</span>
                  </div>
                  <div className="streak-box">
                    <Icon name="checklist" size={22} />
                    <strong>{selectedAch.totalCount}</strong>
                    <span>tareas en total</span>
                  </div>
                </div>
                {(() => {
                  const earnedCount = selectedAch.achievements.filter((a) => a.earned).length;
                  const totalAch = selectedAch.achievements.length;
                  const achPct = totalAch ? Math.round((earnedCount / totalAch) * 100) : 0;
                  return (
                    <div className="ach-summary-bar">
                      <div className="ach-summary-top">
                        <strong>Progreso de colección</strong>
                        <span>{earnedCount} / {totalAch} · {achPct}%</span>
                      </div>
                      <div className="progress thin" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={achPct} aria-label="Progreso total de logros">
                        <span style={{ width: `${achPct}%`, background: selectedAch.color }} />
                      </div>
                    </div>
                  );
                })()}
              </div>

              <Segmented<'all' | 'earned' | 'pending'>
                label="Filtrar logros"
                value={achFilter}
                onChange={setAchFilter}
                options={[
                  { value: 'all', label: `Todos (${selectedAch.achievements.length})` },
                  { value: 'earned', label: `Hechos (${selectedAch.achievements.filter((a) => a.earned).length})` },
                  { value: 'pending', label: `Pendientes (${selectedAch.achievements.filter((a) => !a.earned).length})` },
                ]}
              />

              {(() => {
                const filtered = selectedAch.achievements.filter((a) => (achFilter === 'all' ? true : achFilter === 'earned' ? a.earned : !a.earned));
                if (filtered.length === 0) {
                  return (
                    <div className="card empty-card">
                      <span className="empty-card-icon" aria-hidden="true">{achFilter === 'earned' ? '🏅' : '🎉'}</span>
                      <p className="empty-card-title">{achFilter === 'earned' ? 'Aún no has conseguido logros' : '¡Los tienes todos!'}</p>
                      <p className="muted small">{achFilter === 'earned' ? 'Marca tu primera tarea para desbloquear tu primera medalla.' : 'Has completado toda la colección.'}</p>
                    </div>
                  );
                }
                return (
                  <div className="ach-grid">
                    {filtered.map((a) => {
                      const pct = Math.min(100, Math.round((a.current / a.target) * 100));
                      return (
                        <button
                          key={a.id}
                          type="button"
                          className={`ach-tile ${a.earned ? 'earned' : 'locked'}`}
                          style={{ '--accent': selectedAch.color } as CSSProperties}
                          onClick={() => setSelectedBadge(a)}
                          aria-label={`${a.name}: ${a.earned ? 'conseguido' : `${a.current} de ${a.target} ${a.unit}`}`}
                        >
                          <span className="ach-medal" aria-hidden="true">
                            {a.icon}
                            {a.earned && (
                              <span className="ach-medal-pip"><Icon name="check" size={12} /></span>
                            )}
                          </span>
                          <span className="ach-tile-name">{a.name}</span>
                          {a.earned ? (
                            <span className="ach-tile-done">Conseguido</span>
                          ) : (
                            <div className="ach-tile-progress">
                              <div className="progress thin"><span style={{ width: `${pct}%`, background: selectedAch.color }} /></div>
                              <span className="ach-tile-count">{a.current}/{a.target}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
              <p className="hint center">Toca cualquier medalla para ver cómo se consigue.</p>
            </section>
          )}
        </>
      )}

      <Sheet
        open={!!draft}
        onClose={() => { if (!busy) setDraft(null); }}
        title={draft?.id ? 'Editar meta' : 'Nueva meta de ahorro'}
      >
        {draft && (
          <form onSubmit={submitGoal} className="form-block">
            {isAdmin && !draft.id && goalsData && (
              <div className="field">
                <span className="field-label">¿Para quién es?</span>
                <div className="chips">
                  {goalsData.children.map((c) => (
                    <button
                      key={c.userId}
                      type="button"
                      className={`chip-person ${draft.userId === c.userId ? 'active' : ''}`}
                      style={{ '--accent': c.color } as CSSProperties}
                      onClick={() => setDraft({ ...draft, userId: c.userId })}
                    >
                      <Avatar name={c.name} color={c.color} avatar={c.avatar} size={24} />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="field">
              <span className="field-label">Icono</span>
              <EmojiPicker presets={GOAL_ICONS} value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} label="Icono de la meta" />
            </div>
            <label className="field">
              <span className="field-label">Nombre</span>
              <input className="field-input" value={draft.name} maxLength={40} placeholder="Una bici nueva" onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
            </label>
            <label className="field">
              <span className="field-label">Precio (€)</span>
              <input className="field-input field-amount" inputMode="decimal" value={draft.target} placeholder="120,00" onChange={(e) => setDraft({ ...draft, target: e.target.value })} />
            </label>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="btn-row">
              <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn btn-primary btn-grow" disabled={busy}>{busy ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear meta'}</button>
            </div>
          </form>
        )}
      </Sheet>

      <Sheet
        open={!!selectedBadge}
        onClose={() => setSelectedBadge(null)}
        title={selectedBadge?.name || 'Logro'}
      >
        {selectedBadge && selectedAch && (() => {
          const pct = Math.min(100, Math.round((selectedBadge.current / selectedBadge.target) * 100));
          return (
            <div className="ach-detail" style={{ '--accent': selectedAch.color } as CSSProperties}>
              <span className={`ach-medal lg ${selectedBadge.earned ? '' : 'locked'}`} aria-hidden="true">
                {selectedBadge.icon}
                {selectedBadge.earned && (
                  <span className="ach-medal-pip"><Icon name="check" size={14} /></span>
                )}
              </span>
              <span className={`badge ${selectedBadge.earned ? 'badge-open' : 'badge-closed'}`}>
                {selectedBadge.earned ? '¡Conseguido!' : 'En progreso'}
              </span>
              <p className="ach-detail-desc">{selectedBadge.desc}</p>
              <div className="ach-detail-progress">
                <div className="progress">
                  <span style={{ width: `${selectedBadge.earned ? 100 : pct}%`, background: selectedBadge.earned ? 'var(--green)' : selectedAch.color }} />
                </div>
                <span className="ach-detail-nums">
                  {selectedBadge.earned
                    ? `Completado · ${selectedBadge.target} ${selectedBadge.unit}`
                    : `${selectedBadge.current} de ${selectedBadge.target} ${selectedBadge.unit} (${pct}%)`}
                </span>
              </div>
              <button type="button" className="btn btn-primary btn-grow" style={{ width: '100%' }} onClick={() => setSelectedBadge(null)}>
                Cerrar
              </button>
            </div>
          );
        })()}
      </Sheet>

      <ConfirmSheet
        open={!!toDelete}
        title="¿Eliminar esta meta?"
        message={toDelete ? `Se eliminará «${toDelete.name}». El dinero ganado no cambia.` : ''}
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onConfirm={confirmDelete}
        onClose={() => { if (!busy) setToDelete(null); }}
      />
    </div>
  );
}

export { ColorPicker };
