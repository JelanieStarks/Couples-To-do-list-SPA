import { build, loadEnv } from 'vite';
import { copyFile } from 'node:fs/promises';
import { validateBackendConfig } from './backend-config.mjs';

const env = { ...loadEnv('production', process.cwd(), 'VITE_'), ...process.env };
validateBackendConfig(env);
await build({ build: { outDir: 'dist-chrome' } });
for (const file of ['manifest.json', 'open-planner.js']) {
  await copyFile('integrations/chrome/' + file, 'dist-chrome/' + file);
}
