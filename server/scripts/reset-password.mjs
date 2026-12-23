// Restablece la contraseña de un administrador o el PIN de un hijo desde la terminal del NAS.
// Uso: node server/scripts/reset-password.mjs <nombre> <nueva contraseña (8+) o PIN (4 números)>
// Dentro de Docker: docker compose exec appcasa node server/scripts/reset-password.mjs Mamá nuevaClave123
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { hashSecret } from '../src/auth.js';

const [name, secret] = process.argv.slice(2);
if (!name || !secret) {
  console.error('Uso: node server/scripts/reset-password.mjs <nombre> <contraseña nueva (8+) o PIN (4 números)>');
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, 'data'));
const db = openDb(dataDir);

const user = db.prepare('SELECT * FROM users WHERE lower(name) = lower(?)').get(name.trim());
if (!user) {
  console.error('No existe ninguna cuenta con ese nombre.');
  db.close();
  process.exit(1);
}

if (user.role === 'admin') {
  if (secret.length < 8) {
    console.error('La contraseña de un administrador debe tener al menos 8 caracteres.');
    db.close();
    process.exit(1);
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashSecret(secret), user.id);
} else {
  if (!/^\d{4}$/.test(secret)) {
    console.error('El PIN de un hijo debe tener exactamente 4 números.');
    db.close();
    process.exit(1);
  }
  db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hashSecret(secret), user.id);
}

db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
console.log(`Hecho: ${user.name} ya puede entrar con ${user.role === 'admin' ? 'la nueva contraseña' : 'el nuevo PIN'}.`);
db.close();
