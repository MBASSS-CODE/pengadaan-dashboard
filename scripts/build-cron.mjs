import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs/promises';

const rootDir = process.cwd();
const entryPoint = path.resolve(rootDir, 'server/utils/cronManager.ts');
const outfile = path.resolve(rootDir, '.output/cron-runner.mjs');

await fs.mkdir(path.dirname(outfile), { recursive: true });

await build({
  entryPoints: [entryPoint],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  sourcemap: false,
  logLevel: 'info',
});

console.log(`[build-cron] Berhasil membuat bundle cron runner: ${outfile}`);
