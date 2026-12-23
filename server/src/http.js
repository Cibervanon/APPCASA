import { isDateStr } from './util.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new ApiError(400, message);
export const unauthorized = (message = 'Inicia sesión para continuar') => new ApiError(401, message);
export const forbidden = (message = 'No tienes permiso para hacer esto') => new ApiError(403, message);
export const notFound = (message = 'No encontrado') => new ApiError(404, message);
export const conflict = (message) => new ApiError(409, message);

export function requireString(value, name, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') throw badRequest(`${name} no es válido`);
  const v = value.trim();
  if (v.length < min) {
    throw badRequest(min <= 1 ? `${name} es obligatorio` : `${name} debe tener al menos ${min} caracteres`);
  }
  if (v.length > max) throw badRequest(`${name} no puede superar ${max} caracteres`);
  return v;
}

export function requireInt(value, name, { min = -Infinity, max = Infinity } = {}) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n)) throw badRequest(`${name} debe ser un número entero`);
  if (n < min) throw badRequest(`${name} es demasiado pequeño`);
  if (n > max) throw badRequest(`${name} es demasiado grande`);
  return n;
}

export function requireBool(value, name) {
  if (typeof value !== 'boolean') throw badRequest(`${name} no es válido`);
  return value;
}

export function requireEnum(value, name, allowed) {
  if (!allowed.includes(value)) throw badRequest(`${name} no es válido`);
  return value;
}

export function requireColor(value, name = 'color', fallback = '#0A84FF') {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(value)) {
    throw badRequest(`${name} no es válido`);
  }
  return value.toUpperCase();
}

export function requireDate(value, name = 'fecha') {
  if (!isDateStr(value)) throw badRequest(`${name} no es válida`);
  return value;
}

export function requireAvatar(value, fallback = '') {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'string') throw badRequest('El avatar no es válido');
  const v = value.trim();
  if (v.length > 12) throw badRequest('El avatar no es válido');
  return v;
}

export function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
