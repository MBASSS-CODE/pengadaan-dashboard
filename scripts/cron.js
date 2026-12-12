import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = process.cwd();

// Load .env locally if invoked without --env-file (Hostinger injects --env-file automatically)
const envPath = path.resolve(rootDir, '.env');
if (!process.env.API_DATA_TOKEN && fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore if .env cannot be loaded
  }
}

// Ensure production DB credentials are used on Hostinger Linux CLI if NODE_ENV wasn't set in cron env
if (
  !process.env.NODE_ENV &&
  (process.argv.includes('--prod') || (process.platform === 'linux' && Boolean(process.env.DB_NAME_PROD)))
) {
  process.env.NODE_ENV = 'production';
}

const isMaintenance = String(process.env.NUXT_PUBLIC_MAINTENANCE_MODE || '').trim().toLowerCase() === 'true';
if (isMaintenance) {
  console.log(`[${new Date().toISOString()}] [Hostinger Cron] Mode Maintenance aktif — eksekusi cron diblokir.`);
  process.exit(0);
}

const loadCronManager = async () => {
  const builtRunner = path.resolve(rootDir, '.output/cron-runner.mjs');
  if (fs.existsSync(builtRunner)) {
    return await import(pathToFileURL(builtRunner).href);
  }

  // Fallback for local dev before running `npm run build`
  const { createJiti } = await import('jiti');
  const jiti = createJiti(import.meta.url);
  return await jiti.import(path.resolve(rootDir, 'server/utils/cronManager.ts'));
};

const main = async () => {
  const force = process.argv.includes('--force');
  const started = Date.now();

  console.log(`[${new Date().toISOString()}] [Hostinger Cron] Memulai pengecekan jadwal (force=${force}, env=${process.env.NODE_ENV || 'development'})...`);

  const cronManager = await loadCronManager();
  await cronManager.loadEndpointsConfig();
  const result = await cronManager.runCronTick('hostinger-cron', { wait: true, force });

  const elapsedSec = Math.round((Date.now() - started) / 1000);
  console.log(`[${new Date().toISOString()}] [Hostinger Cron] Selesai dalam ${elapsedSec}s:`, JSON.stringify(result));

  if (result?.mainResult?.errorCount > 0 && result?.mainResult?.successCount === 0) {
    process.exitCode = 1;
  }
};

main()
  .then(() => {
    process.exit(process.exitCode || 0);
  })
  .catch((err) => {
    console.error(`[${new Date().toISOString()}] [Hostinger Cron] Fatal error:`, err);
    process.exit(1);
  });
