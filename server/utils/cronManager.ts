import { getDataDir } from './dataDir';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'node:crypto';
import * as cron from 'node-cron';
import { syncEndpointData, syncDashboardPrecomputed } from './dataManager';
import { isMergeSourceEndpoint, runAllMergesForYear } from './mergeManager';
import { processPenyediaQueue } from './penyediaManager';

// ─── Master Registry: Daftar SEMUA endpoint yang tersedia ─────────────────────
// Ini adalah "katalog" lengkap. Admin bisa mengaktifkan/menonaktifkan masing-masing.
export const endpointRegistry: Record<string, { endpoint: string; label: string; description: string }[]> = {
  dashboard: [
    { endpoint: 'profil-precomputed', label: 'Dashboard Precomputed Realisasi & RUP', description: 'Data agregasi realisasi dan perencanaan pengadaan' },
    { endpoint: 'afirmasi/summary', label: 'Dashboard Afirmasi Summary', description: 'Ringkasan afirmasi pengadaan' },
    { endpoint: 'afirmasi/table', label: 'Dashboard Afirmasi Table', description: 'Data tabel afirmasi pengadaan' },
    { endpoint: 'profil/precomputed', label: 'Dashboard Profil Precomputed', description: 'Data profil precomputed pengadaan' },
    { endpoint: 'profil/summary', label: 'Dashboard Profil Summary', description: 'Ringkasan profil pengadaan' },
    { endpoint: 'profil/table', label: 'Dashboard Profil Table', description: 'Data tabel profil pengadaan' },
    { endpoint: 'realisasi/penyedia/per-sumber', label: 'Dashboard Realisasi Penyedia Per Sumber', description: 'Realisasi penyedia berdasarkan sumber dana' },
    { endpoint: 'realisasi/summary', label: 'Dashboard Realisasi Summary', description: 'Ringkasan realisasi pengadaan' },
    { endpoint: 'realisasi/table', label: 'Dashboard Realisasi Table', description: 'Data tabel realisasi pengadaan' },
    { endpoint: 'realisasi-rup/search', label: 'Dashboard Realisasi RUP Search', description: 'Pencarian realisasi RUP pengadaan' },
    { endpoint: 'realisasi-rup/summary', label: 'Dashboard Realisasi RUP Summary', description: 'Ringkasan realisasi RUP pengadaan' },
    { endpoint: 'rup/kegiatan/summary', label: 'Dashboard RUP Kegiatan Summary', description: 'Ringkasan kegiatan RUP' },
    { endpoint: 'rup/kegiatan/table', label: 'Dashboard RUP Kegiatan Table', description: 'Data tabel kegiatan RUP' },
    { endpoint: 'rup/summary', label: 'Dashboard RUP Summary', description: 'Ringkasan Rencana Umum Pengadaan' },
    { endpoint: 'rup/table', label: 'Dashboard RUP Table', description: 'Data tabel Rencana Umum Pengadaan' },
  ],
  tender: [
    { endpoint: 'pengumuman', label: 'Pengumuman Tender', description: 'Pengumuman paket tender' },
    { endpoint: 'peserta-tender', label: 'Peserta Tender', description: 'Daftar peserta dan pemenang tender' },
    { endpoint: 'non-tender-pengumuman', label: 'Pengumuman Non-Tender', description: 'Pengumuman paket non-tender' },
    { endpoint: 'pencatatan-non-tender', label: 'Pencatatan Non-Tender', description: 'Daftar pencatatan paket pengadaan non-tender' },
    { endpoint: 'pencatatan-non-tender-realisasi', label: 'Realisasi Non-Tender', description: 'Realisasi pencatatan non-tender' },
    { endpoint: 'pencatatan-swakelola', label: 'Pencatatan Swakelola', description: 'Daftar pencatatan paket pengadaan swakelola' },
    { endpoint: 'pencatatan-swakelola-realisasi', label: 'Realisasi Swakelola', description: 'Realisasi pencatatan pengadaan swakelola' }
  ],
  ekatalog: [
    { endpoint: 'paket-e-purchasing', label: 'Paket E-Purchasing', description: 'Paket e-Purchasing e-Katalog' },
  ],
  'ekatalog-archive': [
    { endpoint: 'paket-e-purchasing', label: 'Paket E-Purchasing (Archive V5)', description: 'Arsip e-Katalog Versi 5' },
  ],
  rup: [
    { endpoint: 'history-kaji-ulang', label: 'History Kaji Ulang', description: 'Riwayat kaji ulang paket RUP' },
    { endpoint: 'master-satker', label: 'Master Satker', description: 'Daftar satuan kerja' },
    { endpoint: 'paket-anggaran-penyedia', label: 'Anggaran Penyedia', description: 'Pagu anggaran paket penyedia' },
    { endpoint: 'paket-anggaran-swakelola', label: 'Anggaran Swakelola', description: 'Pagu anggaran paket swakelola' },
    { endpoint: 'paket-penyedia', label: 'Paket Penyedia', description: 'Detail paket penyedia, PPK, dan metode' },
    { endpoint: 'paket-swakelola', label: 'Paket Swakelola', description: 'Detail paket swakelola' },
    { endpoint: 'paket-swakelola-terumumkan', label: 'Swakelola Terumumkan', description: 'Paket swakelola yang sudah diumumkan' },
    { endpoint: 'program-master', label: 'Program Master', description: 'Daftar program master RUP' },
  ],
};

export interface CronConfig {
  schedule: string;
  enableMainCron?: boolean;
  enablePenyedia?: boolean;
  webhookToken?: string;
}

export interface CronStatus {
  isRunning: boolean;
  startedAt: string | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastTriggerSource: string | null;
  lastScheduledSlot: string | null;
  lastSummary: {
    successCount: number;
    errorCount: number;
    durationMs: number;
  } | null;
  lastError: string | null;
  lastPenyediaRunAt: string | null;
}

const DEFAULT_SCHEDULE = '0 6,12 * * *';
const STALE_LOCK_MS = 30 * 60 * 1000;
const PENYEDIA_MIN_INTERVAL_MS = 14 * 60 * 1000;

// Daftar endpoint aktif per grup (akan di-load dari file config)
let activeEndpoints: Record<string, string[]> = {};

const configPath = path.resolve(getDataDir(), 'cron_config.json');
const logsPath = path.resolve(getDataDir(), 'endpoint_logs.json');
const endpointsConfigPath = path.resolve(getDataDir(), 'endpoints_config.json');
const statusPath = path.resolve(getDataDir(), 'cron_status.json');

const DEFAULT_STATUS: CronStatus = {
  isRunning: false,
  startedAt: null,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastTriggerSource: null,
  lastScheduledSlot: null,
  lastSummary: null,
  lastError: null,
  lastPenyediaRunAt: null,
};

export const isMaintenanceModeEnabled = (): boolean => {
  try {
    if (typeof useRuntimeConfig === 'function') {
      const raw = useRuntimeConfig().public?.maintenanceMode as unknown;
      if (raw === true || String(raw).trim().toLowerCase() === 'true') {
        return true;
      }
    }
  } catch {
    // Fallback outside Nitro context
  }
  return String(process.env.NUXT_PUBLIC_MAINTENANCE_MODE || '').trim().toLowerCase() === 'true';
};

const getEnvCronSecret = (): string => {
  try {
    if (typeof useRuntimeConfig === 'function') {
      const secret = useRuntimeConfig().cronSecret;
      if (secret && String(secret).trim()) return String(secret).trim();
    }
  } catch {
    // Fallback outside Nitro context
  }
  return (process.env.CRON_SECRET || '').trim();
};

// ─── Endpoints Config (Persistence) ───────────────────────────────────────────

/**
 * Load active endpoints config from file, or generate default (all enabled)
 */
export const loadEndpointsConfig = async (): Promise<Record<string, string[]>> => {
  try {
    const data = await fs.readFile(endpointsConfigPath, 'utf-8');
    activeEndpoints = JSON.parse(data);

    // Pastikan grup baru dari endpointRegistry masuk ke activeEndpoints jika belum ada
    let hasNewEndpoints = false;
    for (const [group, items] of Object.entries(endpointRegistry)) {
      if (!activeEndpoints[group]) {
        activeEndpoints[group] = items.map(i => i.endpoint);
        hasNewEndpoints = true;
      }
    }
    if (hasNewEndpoints) {
      await saveEndpointsConfig(activeEndpoints);
    }

    return activeEndpoints;
  } catch {
    // File doesn't exist yet — default: semua endpoint di registry aktif
    const defaultConfig: Record<string, string[]> = {};
    for (const [group, items] of Object.entries(endpointRegistry)) {
      defaultConfig[group] = items.map(i => i.endpoint);
    }
    activeEndpoints = defaultConfig;
    await saveEndpointsConfig(defaultConfig);
    return defaultConfig;
  }
};

/**
 * Save active endpoints config to file
 */
export const saveEndpointsConfig = async (config: Record<string, string[]>): Promise<void> => {
  const dir = path.dirname(endpointsConfigPath);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(endpointsConfigPath, JSON.stringify(config, null, 2), 'utf-8');
  activeEndpoints = config;
};

/**
 * Get the currently active endpoints (from memory, loaded at startup)
 */
export const getActiveEndpoints = (): Record<string, string[]> => {
  return activeEndpoints;
};

// ─── Cron Status Persistence ──────────────────────────────────────────────────

export const getCronStatus = async (): Promise<CronStatus> => {
  try {
    const raw = await fs.readFile(statusPath, 'utf-8');
    const parsed = { ...DEFAULT_STATUS, ...JSON.parse(raw) } as CronStatus;
    if (parsed.isRunning && parsed.startedAt) {
      const elapsed = Date.now() - new Date(parsed.startedAt).getTime();
      if (Number.isNaN(elapsed) || elapsed > STALE_LOCK_MS) {
        parsed.isRunning = false;
      }
    }
    return parsed;
  } catch {
    return { ...DEFAULT_STATUS };
  }
};

const saveCronStatus = async (patch: Partial<CronStatus>): Promise<CronStatus> => {
  const current = await getCronStatus();
  const next: CronStatus = { ...current, ...patch };
  await fs.mkdir(path.dirname(statusPath), { recursive: true });
  await fs.writeFile(statusPath, JSON.stringify(next, null, 2), 'utf-8');
  return next;
};

// ─── Schedule Evaluation (Asia/Jakarta WIB) ───────────────────────────────────

/**
 * Mencari timestamp eksekusi cron terakhir (dalam 24 jam terakhir) pada zona waktu Asia/Jakarta.
 */
export const getLatestScheduledSlotWib = (scheduleStr: string, now: Date = new Date()): Date | null => {
  if (!scheduleStr || !cron.validate(scheduleStr)) return null;

  const task = cron.createTask(scheduleStr, () => {}, { timezone: 'Asia/Jakarta' });
  try {
    const currentMinuteMs = Math.floor(now.getTime() / 60_000) * 60_000;
    for (let offsetMin = 0; offsetMin < 24 * 60; offsetMin++) {
      const candidate = new Date(currentMinuteMs - offsetMin * 60_000);
      if (task.match(candidate)) {
        return candidate;
      }
    }
    return null;
  } finally {
    Promise.resolve(task.destroy()).catch(() => {});
  }
};

export const getNextScheduledRunWib = (scheduleStr: string, now: Date = new Date()): string | null => {
  if (!scheduleStr || !cron.validate(scheduleStr)) return null;

  if (currentTask && currentScheduleStr === scheduleStr) {
    const activeNext = currentTask.getNextRun();
    if (activeNext) return activeNext.toISOString();
  }

  const task = cron.createTask(scheduleStr, () => {}, { timezone: 'Asia/Jakarta' });
  try {
    const startMinuteMs = Math.floor(now.getTime() / 60_000) * 60_000 + 60_000;
    // Scan forward up to 7 days (10080 minutes) in WIB
    for (let offsetMin = 0; offsetMin < 7 * 24 * 60; offsetMin++) {
      const candidate = new Date(startMinuteMs + offsetMin * 60_000);
      if (task.match(candidate)) {
        return candidate.toISOString();
      }
    }
    return null;
  } finally {
    Promise.resolve(task.destroy()).catch(() => {});
  }
};

export const isScheduleDue = (
  config: CronConfig,
  status: CronStatus,
  now: Date = new Date()
): { due: boolean; reason: string; latestSlot: string | null } => {
  if (config.enableMainCron === false) {
    return { due: false, reason: 'main_cron_disabled', latestSlot: null };
  }

  const scheduleStr = config.schedule || DEFAULT_SCHEDULE;
  const latestSlot = getLatestScheduledSlotWib(scheduleStr, now);
  if (!latestSlot) {
    return { due: false, reason: 'no_slot_in_24h', latestSlot: null };
  }

  const slotMs = latestSlot.getTime();
  const lastSlotMs = status.lastScheduledSlot ? new Date(status.lastScheduledSlot).getTime() : 0;
  const lastAttemptMs = status.lastAttemptAt ? new Date(status.lastAttemptAt).getTime() : 0;
  const lastHandledMs = Math.max(
    Number.isFinite(lastSlotMs) ? lastSlotMs : 0,
    Number.isFinite(lastAttemptMs) ? lastAttemptMs : 0
  );

  if (lastHandledMs >= slotMs) {
    return { due: false, reason: 'already_ran_for_slot', latestSlot: latestSlot.toISOString() };
  }

  return { due: true, reason: 'slot_due', latestSlot: latestSlot.toISOString() };
};

// ─── Cron Task State & Full Sync Cycle ────────────────────────────────────────

let currentScheduleStr = DEFAULT_SCHEDULE;
let currentTask: cron.ScheduledTask | null = null;
let penyediaTask: cron.ScheduledTask | null = null;
let isSyncAllRunning = false;

export const runFullSyncCycle = async (sourceLabel: string, slotIso?: string | null) => {
  if (isMaintenanceModeEnabled()) {
    console.log(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Sinkronisasi diblokir karena Mode Maintenance aktif.`);
    return { skipped: true, reason: 'maintenance_mode' };
  }

  const persistedStatus = await getCronStatus();
  if (isSyncAllRunning || persistedStatus.isRunning) {
    console.warn(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Sinkronisasi sedang berjalan, melewati eksekusi ganda.`);
    return { skipped: true, reason: 'already_running' };
  }

  if (Object.keys(activeEndpoints).length === 0) {
    await loadEndpointsConfig();
  }

  isSyncAllRunning = true;
  const startTime = Date.now();
  const startedAtIso = new Date(startTime).toISOString();
  let successCount = 0;
  let errorCount = 0;
  let lastErrMsg: string | null = null;

  await saveCronStatus({
    isRunning: true,
    startedAt: startedAtIso,
    lastTriggerSource: sourceLabel,
    lastError: null,
  });

  try {
    const currentYear = new Date().getFullYear();
    const yearsToSync = [currentYear.toString(), (currentYear - 1).toString()];

    for (const year of yearsToSync) {
      let shouldRunYearMerge = false;

      for (const [group, endpoints] of Object.entries(activeEndpoints)) {
        if (!endpoints) continue;
        for (const endpoint of endpoints) {
          try {
            if (group === 'dashboard' && endpoint === 'profil-precomputed') {
              const res = await syncDashboardPrecomputed(year);
              await logEndpointActivity(group, endpoint, 'Success', res.count, year);
            } else {
              const data = await syncEndpointData(group, endpoint, year, {}, { skipAutoMerge: true });
              await logEndpointActivity(group, endpoint, 'Success', data.length, year);
              if (isMergeSourceEndpoint(group, endpoint)) {
                shouldRunYearMerge = true;
              }
            }
            successCount++;
          } catch (error: any) {
            errorCount++;
            const msg = String(error?.message || error || 'Unknown error').slice(0, 300);
            lastErrMsg = `${group}/${endpoint} (${year}): ${msg}`;
            console.error(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Gagal melakukan sinkronisasi ${group}/${endpoint} tahun ${year}:`, error);
            await logEndpointActivity(group, endpoint, 'Error', 0, year, msg);
          }
        }
      }

      if (shouldRunYearMerge) {
        try {
          await runAllMergesForYear(year, `${sourceLabel}:${year}`);
        } catch (mergeError: any) {
          console.error(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Gagal auto-merge tahun ${year}:`, mergeError);
        }
      }
    }

    const finishedAtIso = new Date().toISOString();
    const durationMs = Date.now() - startTime;
    const config = await getCronConfig();
    const resolvedSlot = slotIso ?? getLatestScheduledSlotWib(config.schedule || DEFAULT_SCHEDULE)?.toISOString() ?? null;

    await saveCronStatus({
      isRunning: false,
      lastAttemptAt: finishedAtIso,
      lastSuccessAt: successCount > 0 ? finishedAtIso : persistedStatus.lastSuccessAt,
      lastTriggerSource: sourceLabel,
      lastScheduledSlot: resolvedSlot ?? persistedStatus.lastScheduledSlot,
      lastSummary: { successCount, errorCount, durationMs },
      lastError: lastErrMsg,
    });

    console.log(
      `[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Siklus sinkronisasi selesai dalam ${Math.round(durationMs / 1000)}s (Sukses: ${successCount}, Error: ${errorCount}).`
    );

    return { skipped: false, successCount, errorCount, durationMs, lastError: lastErrMsg };
  } catch (fatalError: any) {
    const finishedAtIso = new Date().toISOString();
    const msg = String(fatalError?.message || fatalError || 'Fatal sync error').slice(0, 300);
    await saveCronStatus({
      isRunning: false,
      lastAttemptAt: finishedAtIso,
      lastTriggerSource: sourceLabel,
      lastSummary: { successCount, errorCount: errorCount + 1, durationMs: Date.now() - startTime },
      lastError: msg,
    });
    throw fatalError;
  } finally {
    isSyncAllRunning = false;
  }
};

export const getCronConfig = async (): Promise<CronConfig> => {
  try {
    const data = await fs.readFile(configPath, 'utf-8');
    const parsed = JSON.parse(data);
    return { schedule: DEFAULT_SCHEDULE, ...parsed };
  } catch {
    return { schedule: DEFAULT_SCHEDULE };
  }
};

export const saveCronConfig = async (
  newConfig: { schedule?: string; enablePenyedia?: boolean; enableMainCron?: boolean; webhookToken?: string },
  options: { reload?: boolean } = {}
): Promise<CronConfig> => {
  if (newConfig.schedule && !cron.validate(newConfig.schedule)) {
    throw new Error(`Format cron '${newConfig.schedule}' tidak valid.`);
  }
  const currentConfig = await getCronConfig();
  const config: CronConfig = { ...currentConfig, ...newConfig };
  const dir = path.dirname(configPath);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(configPath, JSON.stringify(config, null, 2), 'utf-8');
  if (options.reload !== false) {
    await reloadCronJob();
  }
  return config;
};

export const getOrCreateCronToken = async (): Promise<{ token: string; source: 'env' | 'config' }> => {
  const envSecret = getEnvCronSecret();
  if (envSecret) {
    return { token: envSecret, source: 'env' };
  }

  const config = await getCronConfig();
  if (config.webhookToken && config.webhookToken.trim()) {
    return { token: config.webhookToken.trim(), source: 'config' };
  }

  const generated = crypto.randomBytes(24).toString('hex');
  await saveCronConfig({ webhookToken: generated }, { reload: false });
  return { token: generated, source: 'config' };
};

export const regenerateCronToken = async (): Promise<{ token: string; source: 'env' | 'config' }> => {
  const generated = crypto.randomBytes(24).toString('hex');
  await saveCronConfig({ webhookToken: generated }, { reload: false });
  const envSecret = getEnvCronSecret();
  return envSecret
    ? { token: envSecret, source: 'env' }
    : { token: generated, source: 'config' };
};

export const getEndpointLogs = async () => {
  try {
    const data = await fs.readFile(logsPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    return [];
  }
};

export const logEndpointActivity = async (
  group: string,
  endpoint: string,
  status: string,
  count: number,
  year: string = 'N/A',
  errorMessage?: string
) => {
  const logs = await getEndpointLogs();
  const timestamp = new Date().toISOString();

  const existingIdx = logs.findIndex((l: any) => l.group === group && l.endpoint === endpoint && l.year === year);
  const newLog: Record<string, any> = { group, endpoint, year, status, count, lastUpdated: timestamp };
  if (errorMessage) {
    newLog.errorMessage = errorMessage;
  }

  if (existingIdx !== -1) {
    logs[existingIdx] = newLog;
  } else {
    logs.push(newLog);
  }

  const dir = path.dirname(logsPath);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(logsPath, JSON.stringify(logs, null, 2), 'utf-8');
};

export const triggerSyncAll = async (sourceLabel: string = 'Manual Sync', slotIso?: string | null) => {
  if (isMaintenanceModeEnabled()) {
    throw new Error('Mode Maintenance aktif: sinkronisasi diblokir.');
  }
  // Do not block the caller, run in background
  setTimeout(async () => {
    try {
      await runFullSyncCycle(sourceLabel, slotIso);
    } catch (err) {
      console.error(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Background sync error:`, err);
    }
  }, 100);
};

export const runCronTick = async (
  sourceLabel: string = 'external-cron',
  options: { wait?: boolean; force?: boolean } = {}
) => {
  if (isMaintenanceModeEnabled()) {
    console.log(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Cron tick diblokir karena Mode Maintenance aktif.`);
    return {
      blocked: true,
      reason: 'maintenance_mode',
      mainTriggered: false,
      penyediaExecuted: false,
    };
  }

  await loadEndpointsConfig();
  const config = await getCronConfig();
  const status = await getCronStatus();
  const dueCheck = isScheduleDue(config, status);

  let mainTriggered = false;
  let mainResult: any = null;
  let mainReason = dueCheck.reason;

  if (options.force || dueCheck.due) {
    mainTriggered = true;
    mainReason = options.force ? 'forced' : dueCheck.reason;
    if (options.wait) {
      mainResult = await runFullSyncCycle(sourceLabel, dueCheck.latestSlot);
    } else {
      await triggerSyncAll(sourceLabel, dueCheck.latestSlot);
    }
  }

  let penyediaExecuted = false;
  let penyediaReason = 'disabled';
  const isPenyediaEnabled = config.enablePenyedia !== false;

  if (isPenyediaEnabled) {
    const lastPenyediaMs = status.lastPenyediaRunAt ? new Date(status.lastPenyediaRunAt).getTime() : 0;
    const shouldRunPenyedia = options.force || !lastPenyediaMs || (Date.now() - lastPenyediaMs >= PENYEDIA_MIN_INTERVAL_MS);

    if (shouldRunPenyedia) {
      penyediaReason = 'executed';
      const executePenyedia = async () => {
        try {
          await processPenyediaQueue();
          await saveCronStatus({ lastPenyediaRunAt: new Date().toISOString() });
        } catch (err) {
          console.error(`[${new Date().toLocaleString('id-ID')}] [${sourceLabel}] Gagal menjalankan queue penyedia:`, err);
        }
      };

      if (options.wait) {
        await executePenyedia();
      } else {
        setTimeout(executePenyedia, 50);
      }
      penyediaExecuted = true;
    } else {
      penyediaReason = 'cooldown_active';
    }
  }

  return {
    blocked: false,
    mainTriggered,
    mainReason,
    mainResult,
    latestSlot: dueCheck.latestSlot,
    penyediaExecuted,
    penyediaReason,
  };
};

export const checkAndRunCatchupSync = async (hasAllRequiredData: boolean) => {
  if (isMaintenanceModeEnabled()) {
    console.log('[Startup] Mode Maintenance aktif: auto-sync & catch-up dilewati.');
    return;
  }

  const config = await getCronConfig();
  const status = await getCronStatus();

  if (!hasAllRequiredData) {
    console.log('[Startup] Data wajib belum lengkap. Memulai sinkronisasi awal di latar belakang...');
    await triggerSyncAll('startup-initial');
    return;
  }

  const dueCheck = isScheduleDue(config, status);
  if (dueCheck.due) {
    console.log(`[Startup] Terdeteksi jadwal sinkronisasi terlewat (slot ${dueCheck.latestSlot}). Memulai catch-up di latar belakang...`);
    await triggerSyncAll('startup-catchup', dueCheck.latestSlot);
  } else {
    console.log(`[Startup] Jadwal sinkronisasi up-to-date (${dueCheck.reason}).`);
  }
};

export const reloadCronJob = async () => {
  const config = await getCronConfig();
  if (currentTask) {
    await Promise.resolve(currentTask.destroy()).catch(() => {});
    currentTask = null;
  }

  currentScheduleStr = config.schedule || DEFAULT_SCHEDULE;
  const isPenyediaEnabled = config.enablePenyedia !== false;
  const isMainCronEnabled = config.enableMainCron !== false;

  if (isMainCronEnabled) {
    currentTask = cron.schedule(currentScheduleStr, async () => {
      if (isMaintenanceModeEnabled()) {
        console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Dilewati karena Mode Maintenance aktif.`);
        return;
      }
      console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Memulai sinkronisasi data otomatis dengan jadwal:`, currentScheduleStr);
      const latestSlot = getLatestScheduledSlotWib(currentScheduleStr)?.toISOString() ?? null;
      await runFullSyncCycle('node-cron', latestSlot);
    }, {
      timezone: 'Asia/Jakarta',
      noOverlap: true,
    });
    console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Diperbarui dengan jadwal:`, currentScheduleStr, '(Status: Aktif, Timezone: Asia/Jakarta)');
  } else {
    console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Sinkronisasi otomatis (Main) dimatikan.`);
  }

  if (penyediaTask) {
    await Promise.resolve(penyediaTask.destroy()).catch(() => {});
    penyediaTask = null;
  }

  // Run processPenyediaQueue every 15 minutes
  penyediaTask = cron.schedule('*/15 * * * *', async () => {
    if (isMaintenanceModeEnabled()) {
      return;
    }
    if (!isPenyediaEnabled) {
      console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Antrean penyedia dilewati (Cron dimatikan).`);
      return;
    }
    try {
      await processPenyediaQueue();
      await saveCronStatus({ lastPenyediaRunAt: new Date().toISOString() });
    } catch (error) {
      console.error(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Gagal menjalankan queue penyedia:`, error);
    }
  }, {
    timezone: 'Asia/Jakarta',
    noOverlap: true,
  });
  console.log(`[${new Date().toLocaleString('id-ID')}] [Cron Job] Penyedia queue diset jadwal: */15 * * * * (Status: ${isPenyediaEnabled ? 'Aktif' : 'Mati'}, Timezone: Asia/Jakarta)`);
};
