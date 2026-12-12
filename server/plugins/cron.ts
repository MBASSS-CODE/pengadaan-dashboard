import { reloadCronJob, loadEndpointsConfig, checkAndRunCatchupSync } from '../utils/cronManager';
import { checkMergePrerequisites } from '../utils/mergeManager';

export default defineNitroPlugin(async () => {
  console.log('[Startup] Memuat konfigurasi endpoint aktif...');
  await loadEndpointsConfig();
  console.log('[Startup] Mendaftarkan Cron Job Sinkronisasi Data via cronManager...');
  await reloadCronJob();

  // Auto-sync on startup if required data is empty OR a scheduled WIB cron slot was missed while idle
  try {
    const currentYear = new Date().getFullYear().toString();
    const prerequisites = await checkMergePrerequisites(currentYear);
    await checkAndRunCatchupSync(prerequisites.allRequiredFound);
  } catch (error) {
    console.error('[Startup] Terjadi kesalahan saat memeriksa data awal / catch-up cron:', error);
  }
});
