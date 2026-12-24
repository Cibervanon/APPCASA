import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, apiDownload, errorMessage } from '../api';
import { useAuth, useToast } from '../state';
import {
  Avatar, ConfirmSheet, EmptyState, PageHeader, Segmented, Sheet, Spinner, Stepper,
} from '../components/ui';
import { Icon } from '../components/icons';
import {
  addMonths, capitalize, fmtCents, formatFullDate, formatShortDate, monthLabel, todayStr,
  WEEKDAYS_LONG, WEEKDAYS_SHORT,
} from '../format';
import type { ChildSummary, MonthView } from '../types';

type Tab = 'resumen' | 'registro' | 'comparar';

export default function MonthPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const initial = todayStr();
  const [year, setYear] = useState(Number(initial.slice(0, 4)));
  const [month, setMonth] = useState(Number(initial.slice(5, 7)));
  const [tab, setTab] = useState<Tab>('resumen');
  const [data, setData] = useState<MonthView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [childId, setChildId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<'close' | 'reopen' | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<{ date: string; childId: number } | null>(null);
  const [dayFilter, setDayFilter] = useState<'todos' | 'actividad'>('todos');

  const isAdmin = user?.role === 'admin';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<MonthView>(`/month?year=${year}&month=${month}`);
      setData(res);
      setChildId((prev) => {
        if (prev !== null && res.children.some((c) => c.userId === prev)) return prev;
        const own = user ? res.children.find((c) => c.userId === user.id) : undefined;
        return own?.userId ?? res.children[0]?.userId ?? null;
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year, month, user]);

  useEffect(() => { load(); }, [load]);

  function shiftMonth(delta: number) {
    const next = addMonths(year, month, delta);
    setYear(next.year);
    setMonth(next.month);
  }

  async function changeStatus(action: 'close' | 'reopen') {
    setBusy(true);
    try {
      const updated = await api<MonthView>(`/month/${action}`, { method: 'POST', body: { year, month } });
      setData(updated);
      setConfirm(null);
      toast(action === 'close' ? 'Mes cerrado y guardado' : 'Mes reabierto');
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function downloadCsv() {
    try {
      await apiDownload(`/export/csv?year=${year}&month=${month}`, `propinas-${year}-${String(month).padStart(2, '0')}.csv`);
      toast('CSV descargado');
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  const selectedChild: ChildSummary | undefined = useMemo(
    () => data?.children.find((c) => c.userId === childId) ?? data?.children[0],
    [data, childId],
  );
  const taskMap = useMemo(() => new Map((data?.tasks ?? []).map((t) => [t.id, t])), [data]);
  const nowStr = todayStr();
  const todayMonth = { year: Number(nowStr.slice(0, 4)), month: Number(nowStr.slice(5, 7)) };
  const isCurrent = todayMonth.year === year && todayMonth.month === month;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Mes"
        title={monthLabel(year, month)}
        right={
          data && (
            <span className={`badge ${data.status === 'closed' ? 'badge-closed' : 'badge-open'}`}>
              <Icon name={data.status === 'closed' ? 'lock' : 'clock'} size={13} />
              {data.status === 'closed' ? 'Cerrado' : 'Abierto'}
            </span>
          )
        }
      />

      <div className="month-nav">
        <button type="button" className="icon-btn round" onClick={() => shiftMonth(-1)} aria-label="Mes anterior">
          <Icon name="chevronLeft" size={20} />
        </button>
        <div className="month-nav-label">
          {isCurrent ? (
            <span className="month-nav-hint">Mes en curso</span>
          ) : (
            <button type="button" className="link-btn" onClick={() => { setYear(todayMonth.year); setMonth(todayMonth.month); }}>
              Ir al mes actual
            </button>
          )}
        </div>
        <button type="button" className="icon-btn round" onClick={() => shiftMonth(1)} aria-label="Mes siguiente">
          <Icon name="chevronRight" size={20} />
        </button>
      </div>

      <Segmented<Tab>
        label="Vista del mes"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'resumen', label: 'Resumen' },
          { value: 'registro', label: 'Día a día' },
          { value: 'comparar', label: 'Comparar' },
        ]}
      />

      {loading && !data && <Spinner label="Cargando el mes…" />}

      {error && !data && (
        <EmptyState icon="wifiOff" title="No se ha podido cargar el mes" text={error}>
          <button type="button" className="btn btn-primary" onClick={load}>Reintentar</button>
        </EmptyState>
      )}

      {data && data.children.length === 0 && (
        <EmptyState
          icon="people"
          title="Sin hijos todavía"
          text={isAdmin ? 'Crea una cuenta para cada hijo o hija para empezar a apuntar tareas.' : 'Pide a un administrador que cree tu cuenta.'}
        >
          {isAdmin && <button type="button" className="btn btn-primary" onClick={() => navigate('/familia')}>Ir a Familia</button>}
        </EmptyState>
      )}

      {data && data.children.length > 0 && tab === 'resumen' && (
        <>
          <div className="action-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={downloadCsv}>
              <Icon name="download" size={17} /> CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/imprimir?year=${year}&month=${month}`)}>
              <Icon name="printer" size={17} /> Imprimir / PDF
            </button>
          </div>

          {selectedChild && (
            <section className="card heatmap-card" style={{ '--accent': selectedChild.color } as CSSProperties} aria-label="Mapa de calor del mes">
              <div className="heatmap-head">
                <h2 className="heatmap-title">Mapa de calor · {selectedChild.name}</h2>
                <div className="heatmap-legend" aria-hidden="true">
                  <span>−</span>
                  <span className="heatmap-swatch" />
                  <span className="heatmap-swatch l1" />
                  <span className="heatmap-swatch l2" />
                  <span className="heatmap-swatch l3" />
                  <span>+</span>
                </div>
              </div>
              {data.children.length > 1 && (
                <div className="chips" role="tablist" aria-label="Elegir persona para mapa de calor">
                  {data.children.map((c) => (
                    <button
                      key={c.userId}
                      type="button"
                      role="tab"
                      aria-selected={c.userId === selectedChild.userId}
                      className={`chip-person ${c.userId === selectedChild.userId ? 'active' : ''}`}
                      style={{ '--accent': c.color } as CSSProperties}
                      onClick={() => setChildId(c.userId)}
                    >
                      <Avatar name={c.name} color={c.color} avatar={c.avatar} size={22} />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="heatmap-grid">
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((wd) => (
                  <div key={wd} className="heatmap-wd">{wd}</div>
                ))}
                {(() => {
                  const first = data.days[0];
                  const leading = first ? (first.weekday === 0 ? 6 : first.weekday - 1) : 0;
                  const cells = [];
                  for (let i = 0; i < leading; i++) {
                    cells.push(<span key={`pad-${i}`} className="heatmap-cell empty" aria-hidden="true" />);
                  }
                  for (const day of data.days) {
                    const count = day.byChild[selectedChild.userId]?.totalCount || 0;
                    const level = count === 0 ? '' : count === 1 ? 'l1' : count <= 3 ? 'l2' : 'l3';
                    const dayNum = Number(day.date.slice(8, 10));
                    const isToday = day.date === nowStr;
                    cells.push(
                      <button
                        key={day.date}
                        type="button"
                        className={`heatmap-cell ${level} ${isToday ? 'today' : ''}`}
                        title={`${dayNum}: ${count} ${count === 1 ? 'tarea' : 'tareas'}`}
                        aria-label={`Día ${dayNum}, ${count} ${count === 1 ? 'tarea' : 'tareas'}`}
                        onClick={() => {
                          if (data.canEdit) setEditor({ date: day.date, childId: selectedChild.userId });
                          else setTab('registro');
                        }}
                      >
                        {dayNum}
                      </button>,
                    );
                  }
                  return cells;
                })()}
              </div>
            </section>
          )}

          {data.children.map((child) => (
            <section key={child.userId} className="card summary-card" style={{ '--accent': child.color } as CSSProperties}>
              <div className="summary-head">
                <div className="summary-person">
                  <Avatar name={child.name} color={child.color} avatar={child.avatar} size={44} />
                  <div>
                    <h2 className="summary-name">{child.name}</h2>
                    <p className="summary-meta">{child.totalCount} {child.totalCount === 1 ? 'vez' : 'veces'} este mes</p>
                  </div>
                </div>
                <div className="summary-total">{fmtCents(child.totalCents)}</div>
              </div>

              {child.rows.length === 0 ? (
                <p className="muted pad-sm">No hay tareas configuradas.</p>
              ) : (
                <div className="table" role="table" aria-label={`Resumen de ${child.name}`}>
                  <div className="tr th" role="row">
                    <span role="columnheader">Tarea</span>
                    <span role="columnheader" className="num">Veces</span>
                    <span role="columnheader" className="num">Tarifa</span>
                    <span role="columnheader" className="num">Propina</span>
                  </div>
                  {child.rows.map((r) => (
                    <div className="tr" role="row" key={r.taskId}>
                      <span role="cell" className="td-task">
                        <span className="td-icon" aria-hidden="true">{r.icon}</span>
                        <span>{r.name}{r.deleted ? ' · eliminada' : (r.active === false && !r.deleted ? ' · pausada' : '')}</span>
                      </span>
                      <span role="cell" className="num">{r.count}</span>
                      <span role="cell" className="num">{r.rateCents === null ? 'Varias' : fmtCents(r.rateCents)}</span>
                      <span role="cell" className="num strong">{fmtCents(r.amountCents)}</span>
                    </div>
                  ))}
                  <div className="tr tr-total" role="row">
                    <span role="cell">Total propina</span>
                    <span role="cell" className="num">{child.totalCount}</span>
                    <span role="cell" aria-hidden="true" />
                    <span role="cell" className="num total">{fmtCents(child.totalCents)}</span>
                  </div>
                </div>
              )}
            </section>
          ))}

          {data.status === 'closed' && (
            <p className="closed-note">
              <Icon name="lock" size={15} />
              Mes cerrado{data.closedAt ? ` el ${formatFullDate(data.closedAt.slice(0, 10))}` : ''}{data.closedBy ? ` por ${data.closedBy}` : ''}. Las tarifas nuevas no cambian este mes.
            </p>
          )}

          {isAdmin && (
            <div className="action-row">
              {data.status === 'open' ? (
                <button type="button" className="btn btn-secondary btn-grow" onClick={() => setConfirm('close')}>
                  <Icon name="lock" size={17} /> Cerrar mes
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-grow" onClick={() => setConfirm('reopen')}>
                  <Icon name="refresh" size={17} /> Reabrir mes
                </button>
              )}
            </div>
          )}
        </>
      )}

      {data && data.children.length > 0 && tab === 'registro' && selectedChild && (
        <>
          <div className="chips" role="tablist" aria-label="Elegir persona">
            {data.children.map((c) => (
              <button
                key={c.userId}
                type="button"
                role="tab"
                aria-selected={c.userId === selectedChild.userId}
                className={`chip-person ${c.userId === selectedChild.userId ? 'active' : ''}`}
                style={{ '--accent': c.color } as CSSProperties}
                onClick={() => setChildId(c.userId)}
              >
                <Avatar name={c.name} color={c.color} avatar={c.avatar} size={26} />
                <span>{c.name}</span>
              </button>
            ))}
          </div>

          <div className="segmented segmented-sm">
            <button type="button" className={`segmented-item ${dayFilter === 'todos' ? 'active' : ''}`} onClick={() => setDayFilter('todos')}>Todos los días</button>
            <button type="button" className={`segmented-item ${dayFilter === 'actividad' ? 'active' : ''}`} onClick={() => setDayFilter('actividad')}>Con actividad</button>
          </div>

          {data.canEdit && <p className="hint">Toca un día para corregir cantidades o añadir notas.</p>}

          <div className="card list-card day-list">
            {data.days.map((d) => {
              const cell = d.byChild[String(selectedChild.userId)];
              const entries = Object.entries(cell?.counts || {}).filter(([, n]) => n > 0);
              if (dayFilter === 'actividad' && entries.length === 0) return null;
              const isToday = d.date === nowStr;
              const canOpen = data.canEdit || entries.length > 0;
              return (
                <button
                  key={d.date}
                  type="button"
                  className={`day-row ${entries.length ? '' : 'empty'} ${isToday ? 'today' : ''}`}
                  disabled={!canOpen}
                  onClick={() => setEditor({ date: d.date, childId: selectedChild.userId })}
                >
                  <span className="day-date">
                    <span className="day-wd">{WEEKDAYS_SHORT[d.weekday]}</span>
                    <span className="day-num">{Number(d.date.slice(8))}</span>
                  </span>
                  <span className="day-chips">
                    {entries.length === 0 ? (
                      <span className="day-none">Sin actividad</span>
                    ) : entries.map(([tid, n]) => {
                      const meta = taskMap.get(Number(tid));
                      return (
                        <span key={tid} className="day-chip">
                          <span aria-hidden="true">{meta?.icon || '•'}</span> ×{n}
                        </span>
                      );
                    })}
                  </span>
                  <span className="day-total">{cell && cell.totalCents > 0 ? fmtCents(cell.totalCents) : ''}</span>
                  {data.canEdit && entries.length > 0 && <Icon name="pencil" size={15} className="day-edit" />}
                </button>
              );
            })}
            {dayFilter === 'actividad' && data.days.every((d) => Object.values(d.byChild[String(selectedChild.userId)]?.counts || {}).every((n) => !n)) && (
              <p className="muted pad-sm">No hay tareas marcadas este mes.</p>
            )}
          </div>
        </>
      )}

      {data && data.children.length > 0 && tab === 'comparar' && (
        <CompareTab data={data} />
      )}

      <ConfirmSheet
        open={confirm !== null}
        title={confirm === 'close' ? '¿Cerrar el mes?' : '¿Reabrir el mes?'}
        message={confirm === 'close'
          ? 'Se guardará una foto del resumen de cada persona. Las tarifas que cambies después no modificarán este mes. Podrás reabrirlo si hace falta.'
          : 'El mes volverá a estar abierto. Los cambios de tarifas que hagas se aplicarán a sus registros y se podrán editar los días.'}
        confirmLabel={confirm === 'close' ? 'Cerrar mes' : 'Reabrir mes'}
        busy={busy}
        onConfirm={() => changeStatus(confirm === 'close' ? 'close' : 'reopen')}
        onClose={() => { if (!busy) setConfirm(null); }}
      />

      {editor && data && (
        <DaySheet
          key={`${editor.date}-${editor.childId}`}
          view={data}
          date={editor.date}
          child={data.children.find((c) => c.userId === editor.childId) || selectedChild!}
          editable={data.canEdit}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); load(); }}
        />
      )}
    </div>
  );
}

function CompareTab({ data }: { data: MonthView }) {
  const max = Math.max(1, ...data.children.map((c) => c.totalCents));
  const sorted = [...data.children].sort((a, b) => b.totalCents - a.totalCents);
  const leader = sorted[0];
  const second = sorted[1];
  return (
    <div className="card compare-card">
      <h2 className="card-title">Comparación de {monthLabel(data.year, data.month)}</h2>
      {data.children.map((c) => (
        <div key={c.userId} className="compare-row">
          <div className="compare-head">
            <Avatar name={c.name} color={c.color} avatar={c.avatar} size={34} />
            <span className="compare-name">{c.name}</span>
            <span className="compare-amount">{fmtCents(c.totalCents)}</span>
          </div>
          <div className="bar" role="presentation">
            <span style={{ width: `${Math.max(c.totalCents > 0 ? 4 : 0, Math.round((c.totalCents / max) * 100))}%`, background: c.color }} />
          </div>
          <div className="compare-sub">{c.totalCount} {c.totalCount === 1 ? 'vez' : 'veces'}</div>
        </div>
      ))}
      {leader && second && (
        <p className="compare-note">
          {leader.totalCents === second.totalCents
            ? `¡Empate entre ${leader.name} y ${second.name}!`
            : `${leader.name} va por delante con ${fmtCents(leader.totalCents - second.totalCents)} más que ${second.name}.`}
        </p>
      )}
    </div>
  );
}

function DaySheet({
  view, date, child, editable, onClose, onSaved,
}: {
  view: MonthView;
  date: string;
  child: ChildSummary;
  editable: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const day = view.days.find((d) => d.date === date);
  const cell = day?.byChild[String(child.userId)];
  const editableTasks = useMemo(() => view.tasks.filter((t) => !t.deleted), [view.tasks]);
  const [counts, setCounts] = useState<Record<string, number>>(() => ({ ...(cell?.counts || {}) }));
  const [notes, setNotes] = useState<Record<string, string>>(() => ({ ...(cell?.notes || {}) }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const previewTotal = editableTasks.reduce((sum, t) => sum + (counts[t.id] || 0) * t.rateCents, 0);
  const wd = WEEKDAYS_LONG[day?.weekday ?? 0];

  async function save() {
    setBusy(true);
    setError('');
    try {
      const payloadCounts: Record<string, number> = {};
      const payloadNotes: Record<string, string> = {};
      for (const t of editableTasks) {
        payloadCounts[t.id] = counts[t.id] || 0;
        payloadNotes[t.id] = notes[t.id] || '';
      }
      await api('/entries/day', { method: 'PUT', body: { userId: child.userId, date, counts: payloadCounts, notes: payloadNotes } });
      toast('Día guardado');
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!editable) {
    const entries = Object.entries(cell?.counts || {}).filter(([, n]) => n > 0);
    return (
      <Sheet open onClose={onClose} title={capitalize(wd) + ' ' + formatShortDate(date)} subtitle={`${child.name} · ${fmtCents(cell?.totalCents || 0)}`}>
        {entries.length === 0 ? (
          <p className="sheet-text">Sin actividad este día.</p>
        ) : (
          <div className="card list-card">
            {entries.map(([tid, n]) => {
              const meta = view.tasks.find((t) => t.id === Number(tid));
              const note = cell?.notes?.[tid];
              return (
                <div key={tid} className="list-row">
                  <span className="row-emoji" aria-hidden="true">{meta?.icon || '•'}</span>
                  <div className="row-main">
                    <span className="row-title">{meta?.name || 'Tarea'}</span>
                    {note && <span className="row-sub">{note}</span>}
                  </div>
                  <span className="row-value">×{n}</span>
                </div>
              );
            })}
          </div>
        )}
        {cell && (cell.totalCount > 0) && (
          <p className="sheet-total">Total del día: <strong>{fmtCents(cell.totalCents)}</strong></p>
        )}
        <button type="button" className="btn btn-secondary btn-grow" onClick={onClose}>Cerrar</button>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={() => { if (!busy) onClose(); }}
      title={`${capitalize(wd)} ${formatShortDate(date)}`}
      subtitle={`${child.name} · ${fmtCents(previewTotal)}`}
      footer={
        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="button" className="btn btn-primary btn-grow" onClick={save} disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar día'}
          </button>
        </div>
      }
    >
      <div className="day-edit-list">
        {editableTasks.length === 0 && <p className="sheet-text">No hay tareas activas ni pausadas para editar.</p>}
        {editableTasks.map((t) => (
          <div key={t.id} className={`day-edit-row ${t.active ? '' : 'paused'}`}>
            <div className="day-edit-top">
              <span className="row-emoji" aria-hidden="true">{t.icon}</span>
              <div className="row-main">
                <span className="row-title">{t.name}{t.active ? '' : ' · pausada'}</span>
                <span className="row-sub">{fmtCents(t.rateCents)} por vez</span>
              </div>
              <Stepper
                name={t.name}
                value={counts[t.id] || 0}
                onChange={(next) => setCounts((prev) => ({ ...prev, [t.id]: next }))}
                accent={child.color}
                disabled={busy}
              />
            </div>
            <input
              className="field-input field-sm"
              placeholder="Nota (opcional)"
              value={notes[t.id] || ''}
              maxLength={140}
              onChange={(e) => setNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
              aria-label={`Nota para ${t.name}`}
            />
          </div>
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </Sheet>
  );
}
