import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as { version: string };
const buildId = process.env.BUILD_ID || `${pkg.version}-${Date.now().toString(36)}`;

// Genera sw.js y version.json dentro de dist al terminar la compilación.
function pwaPlugin(): Plugin {
  return {
    name: 'appcasa-pwa-files',
    apply: 'build',
    closeBundle() {
      const dist = path.join(rootDir, 'dist');
      if (!fs.existsSync(dist)) return;
      const template = fs
        .readFileSync(path.join(rootDir, 'sw.template.js'), 'utf8')
        .replaceAll('__BUILD_ID__', buildId);
      fs.writeFileSync(path.join(dist, 'sw.js'), template);
      fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ version: pkg.version, buildId }));
    },
  };
}

export default defineConfig({
  plugins: [react(), pwaPlugin()],
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
});
