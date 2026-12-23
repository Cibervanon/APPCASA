import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '../..');

export function readVersion(webDir, fallback = { version: '1.0.0-dev', buildId: 'dev' }) {
  try {
    const raw = fs.readFileSync(path.join(webDir, 'version.json'), 'utf8');
    const data = JSON.parse(raw);
    if (data.version && data.buildId) return { version: data.version, buildId: data.buildId };
  } catch {
    // Sin compilación web: modo desarrollo.
  }
  return fallback;
}

export function loadConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || path.join(ROOT_DIR, 'data'));
  const webDir = path.resolve(env.WEB_DIR || path.join(ROOT_DIR, 'web', 'dist'));
  return {
    port: Number(env.PORT || 8080),
    host: env.HOST || '127.0.0.1',
    dataDir,
    webDir,
    version: readVersion(webDir),
  };
}
