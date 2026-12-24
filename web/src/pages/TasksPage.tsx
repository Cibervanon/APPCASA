import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import { useToast } from '../state';
import {
  ConfirmSheet, EmojiPicker, EmptyState, PageHeader, Sheet, Spinner, Toggle,
} from '../components/ui';
import { Icon } from '../components/icons';
import { centsToInput, fmtCents, parseEuros, todayStr } from '../format';
import { TASK_TEMPLATES, type TaskTemplate } from '../components/TaskTemplates';
import type { TaskFrequency } from '../types';

interface Task {
  id: number;
  name: string;
  icon: string;
  rateCents: number;
  active: boolean;
  sortOrder: number;
  frequency: TaskFrequency;
  subtasks: string[];
  specialDate: string | null;
}

interface Draft {
  id?: number;
  name: string;
  icon: string;
  rate: string;
  active: boolean;
  apply: boolean;
  originalRate: number | null;
  frequency: TaskFrequency;
  subtasks: string[];
  newSubtask: string;
  specialDate: string;
}

const TASK_ICONS = ['🧺', '🍽️', '🧹', '🛏️', '🗑️', '🧼', '🐕', '🌱', '🛒', '🚿', '🧽', '🍳', '👕', '🚗', '📚', '✨', '✅'];

export default function TasksPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Task | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setTasks(await api<Task[]>('/tasks'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate(frequency: TaskFrequency = 'daily') {
    setFormError('');
    setDraft({
      name: '', icon: frequency === 'special' ? '✨' : '✅', rate: '', active: true, apply: true, originalRate: null,
      frequency, subtasks: [], newSubtask: '', specialDate: todayStr(),
    });
  }

  function applyTemplate(tpl: TaskTemplate) {
    setTemplatesOpen(false);
    setFormError('');
    setDraft({
      name: tpl.name, icon: tpl.icon, rate: tpl.rate, active: true, apply: true, originalRate: null,
      frequency: tpl.frequency, subtasks: [...tpl.subtasks], newSubtask: '', specialDate: todayStr(),
    });
  }

  function openEdit(task: Task) {
    setFormError('');
    setDraft({
      id: task.id,
      name: task.name,
      icon: task.icon,
      rate: centsToInput(task.rateCents),
      active: task.active,
      apply: true,
      originalRate: task.rateCents,
      frequency: task.frequency || 'daily',
      subtasks: [...(task.subtasks || [])],
      newSubtask: '',
      specialDate: task.specialDate || todayStr(),
    });
  }

  function addSubtaskToDraft() {
    if (!draft) return;
    const label = draft.newSubtask.trim();
    if (!label) return;
    if (draft.subtasks.includes(label)) { setDraft({ ...draft, newSubtask: '' }); return; }
    if (draft.subtasks.length >= 12) { setFormError('Máximo 12 subtareas por tarea'); return; }
    setDraft({ ...draft, subtasks: [...draft.subtasks, label], newSubtask: '' });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    if (!draft.name.trim()) { setFormError('Escribe el nombre de la tarea'); return; }
    const cents = parseEuros(draft.rate);
    if (cents === null || cents < 0) { setFormError('Escribe una tarifa válida, por ejemplo 4 o 3,50'); return; }
    const pendingSub = draft.newSubtask.trim();
    const subtasks = draft.frequency === 'weekly'
      ? []
      : (pendingSub && !draft.subtasks.includes(pendingSub) ? [...draft.subtasks, pendingSub] : draft.subtasks);
    setBusy(true);
    setFormError('');
    try {
      const payload: Record<string, unknown> = {
        name: draft.name.trim(),
        icon: draft.icon || '✅',
        rateCents: cents,
        active: draft.active,
        frequency: draft.frequency,
        subtasks,
        ...(draft.frequency === 'special' ? { specialDate: draft.specialDate || todayStr() } : {}),
      };
      if (draft.id) {
        if (draft.originalRate !== null && cents !== draft.originalRate) payload.applyToOpenMonths = draft.apply;
        await api(`/tasks/${draft.id}`, { method: 'PATCH', body: payload });
        toast('Tarea actualizada');
      } else {
        await api('/tasks', { method: 'POST', body: payload });
        toast(draft.frequency === 'special' ? 'Tarea especial creada y aviso enviado' : 'Tarea creada');
      }
      setDraft(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(task: Task) {
    const next = !task.active;
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, active: next } : t)));
    try {
      await api(`/tasks/${task.id}`, { method: 'PATCH', body: { active: next } });
      toast(next ? `«${task.name}» activada` : `«${task.name}» pausada`);
    } catch (err) {
      toast(errorMessage(err));
      load();
    }
  }

  async function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= tasks.length) return;
    const next = [...tasks];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    setTasks(next);
    try {
      await api('/tasks/reorder', { method: 'POST', body: { ids: next.map((t) => t.id) } });
    } catch (err) {
      toast(errorMessage(err));
      load();
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api(`/tasks/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      setDraft(null);
      toast('Tarea eliminada. Su historial se conserva.');
      await load();
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const rateChanged = !!draft && draft.id !== undefined && draft.originalRate !== null && parseEuros(draft.rate) !== draft.originalRate;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Administración"
        title="Tareas y tarifas"
        right={
          <div className="btn-row">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTemplatesOpen(true)}>
              Plantillas
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openCreate('daily')}>
              <Icon name="plus" size={17} /> Nueva
            </button>
          </div>
        }
        subtitle="La misma lista de tareas y precios para todos los hijos."
      />

      {loading && tasks.length === 0 && <Spinner label="Cargando…" />}
      {error && tasks.length === 0 && (
        <EmptyState icon="wifiOff" title="No se han podido cargar las tareas" text={error}>
          <button type="button" className="btn btn-primary" onClick={load}>Reintentar</button>
        </EmptyState>
      )}

      {!loading && tasks.length === 0 && !error && (
        <EmptyState icon="checklist" title="No hay tareas" text="Crea la primera tarea con su tarifa por vez o usa una plantilla.">
          <button type="button" className="btn btn-secondary" onClick={() => setTemplatesOpen(true)}>Usar plantilla</button>
          <button type="button" className="btn btn-primary" onClick={() => openCreate('daily')}>Nueva tarea</button>
        </EmptyState>
      )}

      {tasks.length > 0 && (
        <>
          <div className="card list-card">
            {tasks.map((task, index) => (
              <div key={task.id} className={`list-row task-admin-row ${task.active ? '' : 'paused'}`}>
                <span className="row-emoji big" aria-hidden="true">{task.icon}</span>
                <button type="button" className="row-main row-main-btn" onClick={() => openEdit(task)}>
                  <span className="row-title">
                    {task.name}
                    {task.frequency === 'weekly' && <span className="task-badge weekly">Semanal</span>}
                    {task.frequency === 'special' && <span className="task-badge special">Especial</span>}
                  </span>
                  <span className="row-sub">
                    {fmtCents(task.rateCents)}
                    {task.frequency === 'weekly' ? ' por semana' : ' por vez'}
                    {task.frequency === 'special' && task.specialDate ? ` · ${task.specialDate}` : ''}
                    {task.subtasks && task.subtasks.length > 0 ? ` · ${task.subtasks.length} subtareas` : ''}
                    {task.active ? '' : ' · pausada'}
                  </span>
                </button>
                <div className="reorder">
                  <button type="button" className="icon-btn sm" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Subir ${task.name}`}>
                    <Icon name="chevronUp" size={17} />
                  </button>
                  <button type="button" className="icon-btn sm" onClick={() => move(index, 1)} disabled={index === tasks.length - 1} aria-label={`Bajar ${task.name}`}>
                    <Icon name="chevronDown" size={17} />
                  </button>
                </div>
                <Toggle checked={task.active} onChange={() => toggleActive(task)} label={`${task.active ? 'Pausar' : 'Activar'} ${task.name}`} />
                <button type="button" className="icon-btn" onClick={() => openEdit(task)} aria-label={`Editar ${task.name}`}>
                  <Icon name="pencil" size={18} />
                </button>
              </div>
            ))}
          </div>
          <p className="hint">Usa las flechas para cambiar el orden en que aparecen. Pausa una tarea para ocultarla sin borrar su historial.</p>
        </>
      )}

      <Sheet
        open={!!draft}
        onClose={() => { if (!busy) setDraft(null); }}
        title={draft?.id ? 'Editar tarea' : 'Nueva tarea'}
        footer={draft ? (
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setDraft(null)} disabled={busy}>Cancelar</button>
            <button type="submit" form="task-form" className="btn btn-primary btn-grow" disabled={busy}>
              {busy ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear tarea'}
            </button>
          </div>
        ) : undefined}
      >
        {draft && (
          <form id="task-form" onSubmit={submit} className="form-block">
            <div className="field">
              <span className="field-label">Icono</span>
              <EmojiPicker presets={TASK_ICONS} value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} label="Icono de la tarea" />
            </div>
            <label className="field">
              <span className="field-label">Nombre</span>
              <input className="field-input" value={draft.name} maxLength={40} placeholder="Poner la mesa" onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus />
            </label>
            <label className="field">
              <span className="field-label">Tipo de tarea</span>
              <div className="chips" role="group" aria-label="Tipo de tarea">
                {([
                  ['daily', 'Diaria'],
                  ['weekly', 'Semanal'],
                  ['special', 'Especial'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`chip-person ${draft.frequency === val ? 'active' : ''}`}
                    onClick={() => setDraft({ ...draft, frequency: val })}
                  >
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <span className="muted small">
                {draft.frequency === 'daily' && 'Se puede marcar cada día con el botón +.'}
                {draft.frequency === 'weekly' && 'El padre la revisa al final de la semana (se paga en el mes del domingo).'}
                {draft.frequency === 'special' && 'Tarea puntual destacada que envía aviso a los hijos al crearla.'}
              </span>
            </label>
            {draft.frequency === 'special' && (
              <label className="field">
                <span className="field-label">Fecha de la tarea especial</span>
                <input type="date" className="field-input" value={draft.specialDate} onChange={(e) => setDraft({ ...draft, specialDate: e.target.value })} />
              </label>
            )}
            <label className="field">
              <span className="field-label">{draft.frequency === 'weekly' ? 'Recompensa semanal (€)' : 'Tarifa por vez (€)'}</span>
              <input className="field-input field-amount" inputMode="decimal" value={draft.rate} placeholder="4,00" onChange={(e) => setDraft({ ...draft, rate: e.target.value })} />
            </label>
            {draft.frequency !== 'weekly' && (
              <div className="field">
                <span className="field-label">Subtareas opcionales (cuentan como 1 tarea)</span>
                <div className="subtask-editor">
                  {draft.subtasks.map((st, idx) => (
                    <div key={`${st}-${idx}`} className="subtask-editor-row">
                      <input
                        className="field-input"
                        value={st}
                        maxLength={40}
                        onChange={(e) => {
                          const copy = [...draft.subtasks];
                          copy[idx] = e.target.value;
                          setDraft({ ...draft, subtasks: copy });
                        }}
                      />
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Quitar subtarea ${st}`}
                        onClick={() => setDraft({ ...draft, subtasks: draft.subtasks.filter((_, i) => i !== idx) })}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  ))}
                  <div className="subtask-editor-row">
                    <input
                      className="field-input"
                      value={draft.newSubtask}
                      maxLength={40}
                      placeholder="Ej.: Lavabo y espejo"
                      onChange={(e) => setDraft({ ...draft, newSubtask: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtaskToDraft(); } }}
                    />
                    <button type="button" className="btn btn-secondary btn-sm" onClick={addSubtaskToDraft}>Añadir</button>
                  </div>
                </div>
                <span className="muted small">Al marcar la última subtarea, la tarea se completa y se paga automáticamente una vez.</span>
              </div>
            )}
            {draft.id !== undefined && rateChanged && (
              <label className="check-row">
                <input type="checkbox" checked={draft.apply} onChange={(e) => setDraft({ ...draft, apply: e.target.checked })} />
                <span>Aplicar la nueva tarifa a las tareas ya marcadas de los meses abiertos. Los meses cerrados no cambian.</span>
              </label>
            )}
            <div className="switch-row">
              <div>
                <span className="row-title">Tarea activa</span>
                <span className="row-sub">Si la desactivas, no aparece en «Hoy» pero se conserva en el historial.</span>
              </div>
              <Toggle checked={draft.active} onChange={(active) => setDraft({ ...draft, active })} label="Tarea activa" />
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            {draft.id !== undefined && (
              <button
                type="button"
                className="btn btn-danger-ghost btn-grow"
                onClick={() => { const task = tasks.find((t) => t.id === draft.id); if (task) setToDelete(task); }}
                disabled={busy}
              >
                <Icon name="trash" size={17} /> Eliminar tarea
              </button>
            )}
          </form>
        )}
      </Sheet>

      <Sheet
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title="Plantillas de tareas"
        subtitle="Elige una base y ajústala a tu gusto antes de guardar."
      >
        <div className="template-grid">
          {TASK_TEMPLATES.map((tpl) => (
            <button key={tpl.id} type="button" className="template-card" onClick={() => applyTemplate(tpl)}>
              <span className="template-emoji" aria-hidden="true">{tpl.icon}</span>
              <div className="template-info">
                <strong>{tpl.name}</strong>
                <span>{tpl.desc}</span>
              </div>
              <span className="template-rate">{tpl.rate} €</span>
            </button>
          ))}
        </div>
      </Sheet>

      <ConfirmSheet
        open={!!toDelete}
        title="¿Eliminar esta tarea?"
        message={toDelete ? `«${toDelete.name}» dejará de aparecer en la app. Las tareas ya marcadas se conservan en el historial de cada mes.` : ''}
        confirmLabel="Eliminar tarea"
        danger
        busy={busy}
        onConfirm={confirmDelete}
        onClose={() => { if (!busy) setToDelete(null); }}
      />
    </div>
  );
}
