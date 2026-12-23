// Genera los iconos PNG de la app a partir de un SVG (ejecutar con: npm run icons).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'web', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function svg({ rounded = true, scale = 1 } = {}) {
  const g = scale;
  const tx = (1024 - 1024 * g) / 2;
  const ty = (1024 - 1024 * g) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0A84FF"/>
      <stop offset="0.55" stop-color="#4F6BFF"/>
      <stop offset="1" stop-color="#6E5CF6"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.25" cy="0.12" r="0.8">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1024" height="1024" rx="${rounded ? 232 : 0}" fill="url(#bg)"/>
  <rect width="1024" height="1024" rx="${rounded ? 232 : 0}" fill="url(#glow)"/>
  <g transform="translate(${tx} ${ty}) scale(${g})">
    <path d="M512 214 L806 462 V756 a44 44 0 0 1 -44 44 H262 a44 44 0 0 1 -44 -44 V462 Z"
      fill="#ffffff" stroke="#ffffff" stroke-width="46" stroke-linejoin="round"/>
    <path d="M512 404 V660 M512 660 L410 558"
      fill="none" stroke="#0A6CFF" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="512" cy="660" r="34" fill="#0A6CFF" stroke="none"/>
  </g>
</svg>`;
}

// Icono redondeado con fondo transparente (para cualquier uso) y otro a sangre para iOS/maskable.
const tasks = [
  { file: 'icon-512.png', size: 512, rounded: true, scale: 1 },
  { file: 'icon-192.png', size: 192, rounded: true, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, rounded: false, scale: 0.78 },
  { file: 'apple-touch-icon.png', size: 180, rounded: false, scale: 0.86 },
];

for (const t of tasks) {
  const buf = Buffer.from(svg({ rounded: t.rounded, scale: t.scale }));
  await sharp(buf).resize(t.size, t.size).png().toFile(path.join(outDir, t.file));
  console.log('Generado', t.file);
}
fs.writeFileSync(path.join(root, 'web', 'public', 'favicon.svg'), svg({ rounded: true }));
console.log('Generado favicon.svg');
