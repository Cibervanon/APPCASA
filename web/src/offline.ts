import { api, ApiError } from './api';
import type { HomeData } from './types';

const HOME_PREFIX = 'casa.home.';
const QUEUE_KEY = 'casa.queue.v1';

export interface QueuedOp {
  opId: string;
  taskId: number;
  date: string;
  delta: number;
  userId?: number;
}

export function newOpId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function saveHomeCache(data: HomeData): void {
  try { localStorage.setItem(HOME_PREFIX + data.date, JSON.stringify(data)); } catch { /* almacenamiento lleno */ }
}

export function loadHomeCache(date: string): HomeData | null {
  try {
    const raw = localStorage.getItem(HOME_PREFIX + date);
    return raw ? (JSON.parse(raw) as HomeData) : null;
  } catch {
    return null;
  }
}

export function readQueue(): QueuedOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeQueue(queue: QueuedOp[]): void {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); } catch { /* ignorar */ }
  window.dispatchEvent(new Event('casa:queue'));
}

export function enqueue(op: QueuedOp): void {
  const queue = readQueue();
  queue.push(op);
  writeQueue(queue);
}

// Envía los cambios pendientes. Cada operación lleva un opId: el servidor no la aplica dos veces.
export async function flushQueue(): Promise<number> {
  let sent = 0;
  for (let guard = 0; guard < 200; guard++) {
    const queue = readQueue();
    if (!queue.length) break;
    const op = queue[0]!;
    try {
      await api('/entries/increment', { method: 'POST', body: op });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) break; // sigue sin conexión
      // Operación rechazada por el servidor (mes cerrado, tarea eliminada…): se descarta.
    }
    writeQueue(readQueue().filter((x) => x.opId !== op.opId));
    sent++;
  }
  return sent;
}
