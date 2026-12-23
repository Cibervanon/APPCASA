import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, errorMessage } from '../api';
import { useAuth } from '../state';
import { EmptyState, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import {
  fmtCents, formatFullDate, monthLabel, todayStr, WEEKDAYS_LONG,
} from '../format';
import type { MonthView } from '../types';

export default function PrintPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { settings } = useAuth();
  const today = todayStr();
  const year = Number(params.get('year') || today.slice(0, 4));
  const month = Number(params.get('month') || today.slice(5, 7));
  const [data, setData] = useState<MonthView | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    api<MonthView>(`/month?year=${year}&month=${month}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [year, month]);

  const taskColumns = useMemo(() => {
    if (!data) return [];
    return data.tasks.filter(
      (t) => !t.deleted || data.children.some((c) => c.rows.some((r) => r.taskId === t.id && r.count > 0)),
    );
  }, [data]);

  const grandTotal = data ? data.children.reduce((sum, c) => sum + c.totalCents, 0) : 0;

  return (
    <div className="print-page">
      <div className="print-toolbar no-print">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/mes')}>
          <Icon name="chevronLeft" size={17} /> Volver
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()} disabled={!data}>
          <Icon name="printer" size={17} /> Imprimir / Guardar PDF
        </button>
      </div>

      {!data && !error && <Spinner label="Preparando el informe…" />}
      {error && !data && (
        <EmptyState icon="wifiOff" title="No se ha podido cargar el informe" text={error}>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/mes')}>Volver</button>
        </EmptyState>
      )}

      {data && (
        <article className="print-doc">
          <header className="print-head">
            <div>
              <p className="print-family">{settings?.familyName || 'AppCasa'}</p>
              <h1>Control de tareas y propina</h1>
              <p className="print-meta">
                {monthLabel(year, month)} · {data.status === 'closed' ? 'Mes cerrado' : 'Mes abierto'}
                {data.status === 'closed' && data.closedBy ? ` por ${data.closedBy}` : ''}
              </p>
            </div>
            <div className="print-total">
              <span>Total del mes</span>
              <strong>{fmtCents(grandTotal)}</strong>
            </div>
          </header>

          {data.children.length === 0 && <p className="print-meta">No hay datos de hijos este mes.</p>}

          {data.children.map((child) => (
            <section key={child.userId} className="print-child">
              <h2>
                <span>{child.avatar} {child.name}</span>
                <span className="print-child-total">{fmtCents(child.totalCents)}</span>
              </h2>
              <table>
                <thead>
                  <tr>
                    <th>Tarea</th>
                    <th className="num">Nº de veces</th>
                    <th className="num">Tarifa por vez</th>
                    <th className="num">Propina</th>
                  </tr>
                </thead>
                <tbody>
                  {child.rows.map((r) => (
                    <tr key={r.taskId}>
                      <td>{r.icon} {r.name}{r.deleted ? ' (eliminada)' : ''}</td>
                      <td className="num">{r.count}</td>
                      <td className="num">{r.rateCents === null ? 'Varias' : fmtCents(r.rateCents)}</td>
                      <td className="num">{fmtCents(r.amountCents)}</td>
                    </tr>
                  ))}
                  {child.rows.length === 0 && (
                    <tr><td colSpan={4}>Sin tareas este mes.</td></tr>
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td>TOTAL PROPINA</td>
                    <td className="num">{child.totalCount}</td>
                    <td />
                    <td className="num">{fmtCents(child.totalCents)}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          ))}

          {data.children.length > 0 && taskColumns.length > 0 && (
            <section className="print-days">
              <h2>Registro diario</h2>
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Día</th>
                    {data.children.map((c) => taskColumns.map((t) => (
                      <th key={`${c.userId}-${t.id}`} className="num print-task-col">
                        <span>{c.name}</span>
                        <small>{t.icon} {t.name}</small>
                      </th>
                    )))}
                  </tr>
                </thead>
                <tbody>
                  {data.days.map((d) => {
                    const [y, m, dd] = d.date.split('-');
                    return (
                      <tr key={d.date}>
                        <td>{dd}/{m}/{y}</td>
                        <td>{WEEKDAYS_LONG[d.weekday]}</td>
                        {data.children.map((c) => taskColumns.map((t) => {
                          const n = d.byChild[String(c.userId)]?.counts?.[String(t.id)] || 0;
                          return <td key={`${c.userId}-${t.id}`} className="num">{n > 0 ? n : '·'}</td>;
                        }))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}

          <footer className="print-foot">
            Generado con AppCasa · Datos guardados en tu NAS · {formatFullDate(today)}
          </footer>
        </article>
      )}
    </div>
  );
}
