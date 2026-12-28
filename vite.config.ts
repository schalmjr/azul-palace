import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Fill dist/sw.js with this build's asset list so the app works offline after a single visit. */
function precacheServiceWorker(): Plugin {
  return {
    name: 'precache-service-worker',
    apply: 'build',
    writeBundle(options, bundle) {
      const assets = Object.keys(bundle)
        .filter((file) => file.startsWith('assets/'))
        .sort()
        .map((file) => `/${file}`);
      const swPath = join(options.dir!, 'sw.js');
      const source = readFileSync(swPath, 'utf8');
      const html = readFileSync(join(options.dir!, 'index.html'), 'utf8');
      const buildId = createHash('sha256').update(source).update(html).update(assets.join()).digest('hex').slice(0, 12);
      const filled = source
        .replace('__BUILD_ID__', buildId)
        .replace('/* __BUILD_ASSETS__ */', assets.map((a) => JSON.stringify(a)).join(', '));
      writeFileSync(swPath, filled);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), precacheServiceWorker()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.{js,ts}'],
    // Needs the Firestore emulator: npm run test:rules
    exclude: ['**/node_modules/**', ...(process.env.FIRESTORE_EMULATOR_HOST ? [] : ['tests/rooms.test.ts', 'tests/groups.test.ts'])],
  },
});
