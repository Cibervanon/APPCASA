import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useAuth, useToast } from '../state';
import {
  Avatar, ConfirmSheet, EmptyState, PageHeader, Segmented, Sheet, Spinner,
} from '../components/ui';
import { Icon } from '../components/icons';
import {
  centsToInput, fmtCents, fmtSignedCents, formatFullDate, monthLabel, MONTHS_SHORT, parseEuros, todayStr,
} from '../format';
import type { MoneyChild, MoneyData } from '../types';

export default function MoneyPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';
  const currentYear = Number(todayStr().slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [data, setData] = useState<MoneyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [paySheet, setPaySheet] = useState<{ childId: number; amount: string; date: string; note: string } | null>(null);
  const [adjSheet, setAdjSheet] = useState<{ childId: number; kind: 'bonus' | 'discount'; amount: string; reason: string; date: string } | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<{ type: 'payment' | 'adjustment'; id: number; childId: number; label: string } | null>(null);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const load = useCallback(async (targetYear: number) => {
    setLoading(true);
    setError('');
    try {
      setData(await api<MoneyData>(`/money?year=${targetYear}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(year); }, [year, load]);

  function openPay(child: MoneyChild) {
    setFormError('');
    setPaySheet({
      childId: child.userId,
      amount: child.balanceCents > 0 ? centsToInput(child.balanceCents) : '',
      date: todayStr(),
      note: '',
    });
  }

  function openAdj(child: MoneyChild) {
    setFormError('');
    setAdjSheet({ childId: child.userId, kind: 'bonus', amount: '', reason: '', date: todayStr() });
  }

  async function submitPay(e: FormEvent) {
    e.preventDefault();
    if (!paySheet) return;
    const cents = parseEuros(paySheet.amount);
    if (cents === null || cents <= 0) { setFormError('Escribe un importe válido, por ejemplo 20 o 12,50'); return; }
    setBusy(true);
    setFormError('');
    try {
      await api('/payments', { method: 'POST', body: { userId: paySheet.childId, amountCents: cents, date: paySheet.date, note: paySheet.note.trim() } });
      setPaySheet(null);
      toast(`Pago de ${fmtCents(cents)} registrado`);
      await load(year);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitAdj(e: FormEvent) {
    e.preventDefault();
    if (!adjSheet) return;
    const cents = parseEuros(adjSheet.amount);
    if (cents === null || cents <= 0) { setFormError('Escribe un importe válido, por ejemplo 5 o 2,50'); return; }
    if (!adjSheet.reason.trim()) { setFormError('Escribe el motivo del ajuste'); return; }
    setBusy(true);
    setFormError('');
    try {
      const signed = adjSheet.kind === 'bonus' ? cents : -cents;
      await api('/adjustments', { method: 'POST', body: { userId: adjSheet.childId, amountCents: signed, reason: adjSheet.reason.trim(), date: adjSheet.date } });
      setAdjSheet(null);
      toast(adjSheet.kind === 'bonus' ? 'Bonificación añadida' : 'Descuento añadido');
      await load(year);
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
      await api(`/${toDelete.type === 'payment' ? 'payments' : 'adjustments'}/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      toast('Movimiento eliminado');
      await load(year);
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const payChild = useMemo(
    () => (paySheet ? data?.children.find((c) => c.userId === paySheet.childId) : undefined),
    [paySheet, data],
  );
  const adjChild = useMemo(
    () => (adjSheet ? data?.children.find((c) => c.userId === adjSheet.childId) : undefined),
    [adjSheet, data],
  );

  return (
    <div className="page">
      <PageHeader eyebrow="Dinero" title="Propinas y pagos" />

      <div className="month-nav">
        <button type="button" className="icon-btn round" onClick={() => setYear((y) => y - 1)} aria-label="Año anterior">
          <Icon name="chevronLeft" size={20} />
        </button>
        <div className="month-nav-label">
          <span>{year}</span>
          {year !== currentYear && (
            <button type="button" className="link-btn" onClick={() => setYear(currentYear)}>Ir al año actual</button>
          )}
        </div>
        <button type="button" className="icon-btn round" onClick={() => setYear((y) => y + 1)} aria-label="Año siguiente" disabled={year >= currentYear}>
          <Icon name="chevronRight" size={20} />
        </button>
      </div>

      {loading && !data && <Spinner label="Cargando…" />}
      {error && !data && (
        <EmptyState icon="wifiOff" title="No se ha podido cargar" text={error}>
          <button type="button" className="btn btn-primary" onClick={() => load(year)}>Reintentar</button>
        </EmptyState>
      )}
      {data && data.children.length === 0 && (
        <EmptyState icon="people" title="Sin hijos todavía" text="Cuando crees cuentas para tus hijos (o actives «También gana propinas» en un administrador) aparecerán aquí sus propinas y su saldo." />
      )}

      {data && data.children.map((child) => {
        const open = !!expanded[child.userId];
        const payments = open ? child.payments : child.payments.slice(0, 3);
        const adjustments = open ? child.adjustments : child.adjustments.slice(0, 3);
        const hasMore = child.payments.length > 3 || child.adjustments.length > 3;
        return (
          <section key={child.userId} className="card money-card" style={{ '--accent': child.color } as CSSProperties}>
            <div className="money-head">
              <Avatar name={child.name} color={child.color} avatar={child.avatar} size={44} />
              <div className="money-who">
                <h2 className="summary-name">{child.name}</h2>
                <p className="summary-meta">Saldo pendiente de cobrar</p>
              </div>
              <div className={`money-balance ${child.balanceCents < 0 ? 'negative' : ''}`}>{fmtCents(child.balanceCents)}</div>
            </div>

            <div className="money-stats">
              <div><span>Ganado</span><strong>{fmtCents(child.totalEarnedCents)}</strong></div>
              <div><span>Pagado</span><strong>{fmtCents(child.totalPaidCents)}</strong></div>
              <div><span>Ajustes</span><strong>{fmtSignedCents(child.adjustmentsCents)}</strong></div>
            </div>

            {isAdmin && (
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm btn-grow" onClick={() => openPay(child)}>
                  <Icon name="wallet" size={17} /> Registrar pago
                </button>
                <button type="button" className="btn btn-secondary btn-sm btn-grow" onClick={() => openAdj(child)}>
                  <Icon name="gift" size={17} /> Bonificar / descontar
                </button>
              </div>
            )}

            {(payments.length > 0 || adjustments.length > 0) && (
              <div className="sub-list">
                {payments.map((p) => (
                  <div key={`p-${p.id}`} className="list-row">
                    <span className="row-icon success"><Icon name="check" size={15} /></span>
                    <div className="row-main">
                      <span className="row-title">Pago · {fmtCents(p.amountCents)}</span>
                      <span className="row-sub">{formatFullDate(p.date)}{p.note ? ` · ${p.note}` : ''}</span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label="Eliminar pago"
                        onClick={() => setToDelete({ type: 'payment', id: p.id, childId: child.userId, label: `el pago de ${fmtCents(p.amountCents)}` })}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {adjustments.map((a) => (
                  <div key={`a-${a.id}`} className="list-row">
                    <span className={`row-icon ${a.amountCents >= 0 ? 'info' : 'warn'}`}><Icon name="gift" size={15} /></span>
                    <div className="row-main">
                      <span className="row-title">{a.amountCents >= 0 ? 'Bonificación' : 'Descuento'} · {fmtSignedCents(a.amountCents)}</span>
                      <span className="row-sub">{formatFullDate(a.date)} · {a.reason}</span>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label="Eliminar ajuste"
                        onClick={() => setToDelete({ type: 'adjustment', id: a.id, childId: child.userId, label: `el ajuste «${a.reason}» (${fmtSignedCents(a.amountCents)})` })}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {child.payments.length === 0 && child.adjustments.length === 0 && (
              <p className="muted small">Todavía no hay pagos ni ajustes. Se puede pagar cuando queráis.</p>
            )}
            {hasMore && (
              <button type="button" className="link-btn center" onClick={() => setExpanded((e) => ({ ...e, [child.userId]: !open }))}>
                {open ? 'Ver menos' : 'Ver todo el historial'}
              </button>
            )}
          </section>
        );
      })}

      {data && data.children.length > 0 && (
        <section className="card history-card">
          <h2 className="card-title">Historial de {year}</h2>
          <div className="table history-table" role="table" aria-label={`Historial de ${year}`}>
            <div className="tr th" role="row" style={{ gridTemplateColumns: `64px repeat(${data.children.length}, minmax(0, 1fr))` }}>
              <span role="columnheader">Mes</span>
              {data.children.map((c) => <span role="columnheader" className="num" key={c.userId}>{c.name}</span>)}
            </div>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const isFuture = data.children.every((c) => c.months.find((x) => x.month === m)?.status === 'future');
              const isCurrent = year === currentYear && m === Number(todayStr().slice(5, 7));
              return (
                <div
                  key={m}
                  className={`tr ${isFuture ? 'future' : ''} ${isCurrent ? 'current' : ''}`}
                  role="row"
                  style={{ gridTemplateColumns: `64px repeat(${data.children.length}, minmax(0, 1fr))` }}
                >
                  <span role="cell" className="td-month">{MONTHS_SHORT[m - 1]}</span>
                  {data.children.map((c) => {
                    const cell = c.months.find((x) => x.month === m);
                    return (
                      <span role="cell" className="num" key={c.userId}>
                        {cell && cell.totalCents > 0 ? fmtCents(cell.totalCents) : '·'}
                      </span>
                    );
                  })}
                </div>
              );
            })}
            <div className="tr tr-total" role="row" style={{ gridTemplateColumns: `64px repeat(${data.children.length}, minmax(0, 1fr))` }}>
              <span role="cell">Total</span>
              {data.children.map((c) => <span role="cell" className="num total" key={c.userId}>{fmtCents(c.yearTotalCents)}</span>)}
            </div>
          </div>
        </section>
      )}

      <Sheet
        open={!!paySheet}
        onClose={() => { if (!busy) setPaySheet(null); }}
        title="Registrar un pago"
        subtitle={payChild ? `${payChild.name} · pendiente ${fmtCents(payChild.balanceCents)}` : ''}
      >
        {paySheet && (
          <form onSubmit={submitPay} className="form-block">
            <label className="field">
              <span className="field-label">Importe (€)</span>
              <input
                className="field-input field-amount"
                inputMode="decimal"
                value={paySheet.amount}
                onChange={(e) => setPaySheet({ ...paySheet, amount: e.target.value })}
                placeholder="20,00"
                autoFocus
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">Fecha</span>
                <input className="field-input" type="date" value={paySheet.date} onChange={(e) => setPaySheet({ ...paySheet, date: e.target.value })} />
              </label>
              <label className="field">
                <span className="field-label">Nota (opcional)</span>
                <input className="field-input" value={paySheet.note} maxLength={120} placeholder="Efectivo, Bizum…" onChange={(e) => setPaySheet({ ...paySheet, note: e.target.value })} />
              </label>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="btn-row">
              <button type="button" className="btn btn-secondary" onClick={() => setPaySheet(null)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn btn-primary btn-grow" disabled={busy}>{busy ? 'Guardando…' : 'Registrar pago'}</button>
            </div>
          </form>
        )}
      </Sheet>

      <Sheet
        open={!!adjSheet}
        onClose={() => { if (!busy) setAdjSheet(null); }}
        title="Bonificación o descuento"
        subtitle={adjChild ? adjChild.name : ''}
      >
        {adjSheet && (
          <form onSubmit={submitAdj} className="form-block">
            <Segmented
              label="Tipo de ajuste"
              value={adjSheet.kind}
              onChange={(kind) => setAdjSheet({ ...adjSheet, kind })}
              options={[{ value: 'bonus', label: 'Bonificación (+)' }, { value: 'discount', label: 'Descuento (−)' }]}
            />
            <label className="field">
              <span className="field-label">Importe (€)</span>
              <input
                className="field-input field-amount"
                inputMode="decimal"
                value={adjSheet.amount}
                onChange={(e) => setAdjSheet({ ...adjSheet, amount: e.target.value })}
                placeholder={adjSheet.kind === 'bonus' ? '5,00' : '2,50'}
              />
            </label>
            <label className="field">
              <span className="field-label">Motivo</span>
              <input
                className="field-input"
                value={adjSheet.reason}
                maxLength={100}
                placeholder={adjSheet.kind === 'bonus' ? 'Por ayudar con la mudanza' : 'Por dejar la ropa sin recoger'}
                onChange={(e) => setAdjSheet({ ...adjSheet, reason: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">Fecha</span>
              <input className="field-input" type="date" value={adjSheet.date} onChange={(e) => setAdjSheet({ ...adjSheet, date: e.target.value })} />
            </label>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <div className="btn-row">
              <button type="button" className="btn btn-secondary" onClick={() => setAdjSheet(null)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn btn-primary btn-grow" disabled={busy}>{busy ? 'Guardando…' : 'Aplicar ajuste'}</button>
            </div>
          </form>
        )}
      </Sheet>

      <ConfirmSheet
        open={!!toDelete}
        title="¿Eliminar este movimiento?"
        message={toDelete ? `Se eliminará ${toDelete.label} y el saldo se recalculará.` : ''}
        confirmLabel="Eliminar"
        danger
        busy={busy}
        onConfirm={confirmDelete}
        onClose={() => { if (!busy) setToDelete(null); }}
      />
    </div>
  );
}
