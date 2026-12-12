import { getDataDir } from './dataDir';
import fs from 'fs/promises';
import path from 'path';
import { isMergeSourceEndpoint, triggerAutoMerge } from './mergeManager';
import { extractAndSavePenyedia } from './penyediaManager';
import { inaprocFetch } from './inaprocFetch';

// In-memory cache & file modification tracking for cross-process freshness
const memoryCache: Record<string, any> = {};
const memoryCacheMtime: Record<string, number> = {};

const DEFAULT_INAPROC_API = 'https://data.inaproc.id/api/v1';

/**
 * Safely resolve Nitro runtimeConfig when running inside server, or fall back to process.env in CLI cron mode.
 */
const getRuntimeConfigSafe = () => {
  try {
    if (typeof useRuntimeConfig === 'function') {
      return useRuntimeConfig();
    }
  } catch {
    // Fallback outside Nitro request/app context (e.g. CLI scripts/cron.js)
  }
  return {
    apiDataToken: process.env.API_DATA_TOKEN,
    apiDataKodeKlpd: process.env.API_DATA_KODE_KLPD,
    apiDataJenis: process.env.API_DATA_JENIS || '1',
    inprocApi: process.env.INPROC_API || DEFAULT_INAPROC_API,
    cronSecret: process.env.CRON_SECRET || '',
    jwtSecret: process.env.JWT_SECRET,
  };
};

const getInaprocBaseUrl = (): string => {
  const cfg = getRuntimeConfigSafe();
  return (cfg.inprocApi || process.env.INPROC_API || DEFAULT_INAPROC_API).replace(/\/+$/, '');
};

const makeHttpError = (statusCode: number, statusMessage: string) => {
  try {
    if (typeof createError === 'function') {
      return createError({ statusCode, statusMessage });
    }
  } catch {
    // Fallback outside Nitro
  }
  const err = new Error(statusMessage) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
};

// ─── Retry & Timeout Configuration ───────────────────────────────────────────
const FETCH_TIMEOUT_MS = 30_000;   // 30 detik timeout per request
const MAX_RETRIES = 3;             // Maksimal 3x percobaan
const BASE_RETRY_DELAY_MS = 5_000; // Jeda awal 5 detik (exponential: 5s → 10s → 20s)

/**
 * Helper: delay execution for a given duration
 */
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Validate that a response is a proper JSON object/array, not an HTML timeout page.
 * INAPROC API sometimes returns an HTML page when it times out internally.
 */
const validateJsonResponse = (response: any, context: string): void => {
  if (typeof response === 'string') {
    // Detect HTML responses (timeout pages, error pages, etc.)
    if (response.trim().startsWith('<') || response.includes('<html') || response.includes('<!DOCTYPE')) {
      throw new Error(`[${context}] API mengembalikan HTML alih-alih JSON (kemungkinan halaman timeout)`);
    }
    // Try to parse if it's a JSON string
    try {
      JSON.parse(response);
    } catch {
      throw new Error(`[${context}] API mengembalikan response yang bukan JSON valid`);
    }
  }
};

/**
 * Resilient fetch wrapper with timeout, retry, and response validation.
 * - Timeout: AbortSignal.timeout (30s default)
 * - Retry: exponential backoff (5s → 10s → 20s)
 * - Validation: rejects HTML responses from INAPROC timeout pages
 */
const fetchWithRetry = async (url: string, options: any = {}, context: string = 'API'): Promise<any> => {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await inaprocFetch(url, {
        ...options,
        timeoutMs: FETCH_TIMEOUT_MS,
      });

      // Validate: pastikan response bukan HTML timeout page
      validateJsonResponse(response, context);

      return response;
    } catch (error: any) {
      lastError = error;

      const isTimeout = error.name === 'TimeoutError' || error.name === 'AbortError';
      const isHtmlResponse = error.message?.includes('HTML');
      const errorType = isTimeout ? 'TIMEOUT' : isHtmlResponse ? 'HTML_RESPONSE' : 'ERROR';

      console.warn(
        `[${new Date().toLocaleString('id-ID')}] [${context}] Percobaan ${attempt}/${MAX_RETRIES} gagal [${errorType}]: ${error.message || error}`
      );

      // Jangan retry jika error client permanen (4xx), kecuali 408 (Request Timeout) & 429 (Too Many Requests / Rate Limit)
      if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 408 && error.statusCode !== 429) {
        console.error(`[${new Date().toLocaleString('id-ID')}] [${context}] Client error ${error.statusCode}, tidak akan di-retry.`);
        throw error;
      }

      // Retry dengan exponential backoff (kecuali percobaan terakhir)
      if (attempt < MAX_RETRIES) {
        const delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
        console.log(`[${new Date().toLocaleString('id-ID')}] [${context}] Menunggu ${delay / 1000}s sebelum retry...`);
        await sleep(delay);
      }
    }
  }

  // Semua percobaan gagal
  console.error(`[${new Date().toLocaleString('id-ID')}] [${context}] Gagal setelah ${MAX_RETRIES}x percobaan.`);
  throw lastError;
};

/**
 * Synchronize data from external API to local file and memory cache
 */
export const syncEndpointData = async (
  group: string,
  endpoint: string,
  tahun: string,
  extraParams: any = {},
  options: { skipAutoMerge?: boolean } = {}
) => {
  // Khusus grup dashboard profil-precomputed, alihkan ke syncDashboardPrecomputed
  if (group === 'dashboard' && endpoint === 'profil-precomputed') {
    const res = await syncDashboardPrecomputed(tahun);
    return [{ success: true, count: res.count }];
  }

  const config = getRuntimeConfigSafe();
  const baseUrl = getInaprocBaseUrl();
  const token = config.apiDataToken;
  const kodeKlpd = config.apiDataKodeKlpd || 'K22';
  const apiJenis = config.apiDataJenis || '1';

  let hasMore = true;
  let cursor = "";
  let allData: any[] = [];
  let pageCount = 0;
  const seenCursors = new Set<string>();

  let fetchComplete = false;
  let lastError: any = null;

  console.log(`[${new Date().toLocaleString('id-ID')}] Starting sync for ${group}/${endpoint}...`);

  while (hasMore) {
    try {
      pageCount++;
      // Menyusun param untuk log agar Anda bisa melihat URL aslinya
      const requestParams: any = {
        tahun
      };

      if (group === 'dashboard') {
        const instansiVal = extraParams?.instansi || extraParams?.kd_klpd || extraParams?.kode_klpd || kodeKlpd;
        requestParams.instansi = instansiVal;

        // Semua endpoint dashboard memerlukan parameter jenis, kecuali realisasi/penyedia/per-sumber
        if (endpoint !== 'realisasi/penyedia/per-sumber') {
          requestParams.jenis = extraParams?.jenis || apiJenis;
        }
      } else {
        Object.assign(requestParams, extraParams);
        const klpdVal = requestParams.kd_klpd || requestParams.kode_klpd || kodeKlpd;
        requestParams.kd_klpd = klpdVal;
        requestParams.kode_klpd = klpdVal;
      }

      if (cursor) requestParams.cursor = cursor;
      
      const queryString = new URLSearchParams(requestParams).toString();
      const targetUrl = `${baseUrl}/${group}/${endpoint}?${queryString}`;
      
      console.log(`[${new Date().toLocaleString('id-ID')}] [Backend API Hit] (Page ${pageCount}) Menghubungi: ${targetUrl}`);

      const response: any = await fetchWithRetry(`/${group}/${endpoint}`, {
        baseURL: baseUrl,
        headers: {
          'Authorization': `Bearer ${token}`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
        },
        params: {
          ...requestParams,
          cursor: cursor || undefined // Send undefined if empty so it doesn't appear in query
        }
      }, `sync:${group}/${endpoint}:p${pageCount}`);
      
      if (pageCount === 1) {
        console.log(`[${new Date().toLocaleString('id-ID')}] [Backend API Response] Data diterima dari ${endpoint}:`, JSON.stringify(response, null, 2).substring(0, 1000) + '... (terpotong agar terminal tidak penuh)');
      }

      // Adjust based on the actual API structure (mendukung array, single summary object, pagination result)
      let items: any[] = [];
      const primaryData = (
        response?.data &&
        typeof response.data === 'object' &&
        !Array.isArray(response.data) &&
        response.data.data !== undefined &&
        Object.keys(response.data).every((k) => ['data', 'meta', 'success', 'message', 'status'].includes(k))
      )
        ? response.data.data
        : response?.data;

      if (Array.isArray(response)) {
        items = response;
      } else if (Array.isArray(primaryData)) {
        items = primaryData;
      } else if (Array.isArray(response.list)) {
        items = response.list;
      } else if (Array.isArray(response.result)) {
        items = response.result;
      } else if (Array.isArray(response.rows)) {
        items = response.rows;
      } else if (primaryData && typeof primaryData === 'object') {
        items = [primaryData];
      } else if (response && typeof response === 'object') {
        const cleanObj = { ...response };
        delete cleanObj.meta;
        delete cleanObj.status;
        delete cleanObj.success;
        delete cleanObj.message;
        if (Object.keys(cleanObj).length > 0) {
          items = [cleanObj];
        }
      }

      allData = [...allData, ...items];

      // Check has_more logic across root and nested meta objects
      const metaObj = response?.meta ?? response?.data?.meta ?? response?.pagination;
      const isHasMore = metaObj?.has_more ?? response?.has_more;
      const nextCursor = metaObj?.cursor || metaObj?.next_cursor || response?.next_cursor || response?.cursor || '';
      
      if (isHasMore === false || isHasMore === 'false') {
        hasMore = false;
        fetchComplete = true;
      } else if (!nextCursor) {
        // Tidak ada cursor lanjutan -> pagination selesai
        hasMore = false;
        fetchComplete = true;
      } else if (seenCursors.has(String(nextCursor))) {
        console.warn(`[${new Date().toLocaleString('id-ID')}] [Pagination Guard] Cursor berulang terdeteksi untuk ${group}/${endpoint}, menghentikan loop.`);
        hasMore = false;
        fetchComplete = true;
      } else {
        seenCursors.add(String(nextCursor));
        cursor = String(nextCursor);
        // Jeda singkat antar halaman untuk menghindari rate-limit INAPROC
        await sleep(120);
      }
    } catch (error: any) {
      console.error(`[${new Date().toLocaleString('id-ID')}] Error fetching data for ${group}/${endpoint} (page ${pageCount}):`, error);
      lastError = error;
      hasMore = false;
      fetchComplete = false;
    }
  }

  const dirPath = path.resolve(getDataDir(), `${group}`);
  const filePath = path.resolve(dirPath, `${endpoint}_${tahun}.json`);

  // Hanya timpa cache disk & RAM jika SELURUH halaman cursor selesai tanpa error.
  // Mencegah bug terpotong menjadi 100 baris apabila halaman ke-2+ mengalami error/timeout.
  if (fetchComplete && !lastError) {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(allData, null, 2), 'utf-8');
      console.log(`[${new Date().toLocaleString('id-ID')}] Successfully synced ${allData.length} records (${pageCount} pages) to ${filePath}`);
    } catch (fsError) {
      console.warn(`[${new Date().toLocaleString('id-ID')}] Could not write cache to file in production:`, fsError);
    }

    // Save to memory cache with disk mtime tracking
    const cacheKey = `${group}_${endpoint}_${tahun}`;
    memoryCache[cacheKey] = allData;
    try {
      const stat = await fs.stat(filePath);
      memoryCacheMtime[cacheKey] = stat.mtimeMs;
    } catch {
      memoryCacheMtime[cacheKey] = Date.now();
    }

    // ── Auto-merge: trigger if this endpoint is a merge source ──
    if (!options.skipAutoMerge && isMergeSourceEndpoint(group, endpoint)) {
      triggerAutoMerge(tahun, `auto_sync:${group}/${endpoint}`);
    }

    // ── Auto-extract Penyedia Queue for ekatalog ──
    if (group === 'ekatalog' && endpoint === 'paket-e-purchasing') {
      // Fire and forget
      extractAndSavePenyedia(tahun).catch(err => {
        console.error(`[${new Date().toLocaleString('id-ID')}] [DataManager] Gagal memicu ekstraksi penyedia:`, err);
      });
    }

    return allData;
  }

  // Jika pagination gagal di tengah jalan (misal di page 2 setelah 100 data), pertahankan cache lengkap lama
  if (lastError) {
    console.warn(
      `[${new Date().toLocaleString('id-ID')}] [Partial Sync Guard] Sinkronisasi ${group}/${endpoint} terhenti di halaman ${pageCount} (terkumpul ${allData.length} data parsial). Cache lama dipertahankan agar data tidak terpotong.`
    );
    const errMsg = lastError?.data?.error || lastError?.message || 'Gagal terhubung ke API INAPROC';
    throw new Error(`[INAPROC API Error] ${errMsg}`);
  }

  return allData;
};

/**
 * Get endpoint data by checking RAM -> File -> API
 */
export const getEndpointData = async (group: string, endpoint: string, tahun: string, extraParams: any = {}, forceRefresh: boolean = false) => {
  const cacheKey = `${group}_${endpoint}_${tahun}`;
  const dirPath = path.resolve(getDataDir(), `${group}`);
  const filePath = path.resolve(dirPath, `${endpoint}_${tahun}.json`);
  
  if (!forceRefresh) {
    // 1. Cek RAM (In-Memory Cache) dengan validasi mtimeMs file di disk
    if (memoryCache[cacheKey]) {
      try {
        const stat = await fs.stat(filePath);
        const cachedMtime = memoryCacheMtime[cacheKey] || 0;
        if (stat.mtimeMs <= cachedMtime) {
          console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - RAM] ${cacheKey}`);
          return memoryCache[cacheKey];
        }
        console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Stale] ${cacheKey} - File di disk lebih baru, memuat ulang...`);
      } catch {
        console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - RAM] ${cacheKey}`);
        return memoryCache[cacheKey];
      }
    }

    // 2. Cek File JSON
    try {
      const [fileData, stat] = await Promise.all([
        fs.readFile(filePath, 'utf-8'),
        fs.stat(filePath)
      ]);
      const parsedData = JSON.parse(fileData);
      
      // Populate RAM cache for future requests
      memoryCache[cacheKey] = parsedData;
      memoryCacheMtime[cacheKey] = stat.mtimeMs;
      console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - File] ${cacheKey}`);
      
      return parsedData;
    } catch (error: any) {
      if (group === 'dashboard' && endpoint === 'profil-precomputed') {
        try {
          const fallbackData = await getDashboardPrecomputed(tahun, getRuntimeConfigSafe().apiDataKodeKlpd || 'K22');
          if (fallbackData) {
            const arr = Array.isArray(fallbackData) ? fallbackData : [fallbackData];
            memoryCache[cacheKey] = arr;
            memoryCacheMtime[cacheKey] = Date.now();
            return arr;
          }
        } catch (_) {}
      }
      if (error.code !== 'ENOENT') {
        console.error(`[${new Date().toLocaleString('id-ID')}] Error reading cache file ${filePath}:`, error);
      }
      console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Miss] ${cacheKey} - File not found or invalid`);
    }
  } else {
    console.log(`[${new Date().toLocaleString('id-ID')}] [Force Refresh] Memaksa pengambilan ulang data ${cacheKey} dari API...`);
  }

  // 3. Jika kosong di RAM dan File (atau jika di-refresh paksa), jalankan syncEndpointData
  if (group === 'merged') {
    return []; // Never sync merged from external API
  }

  try {
    return await syncEndpointData(group, endpoint, tahun, extraParams);
  } catch (syncErr: any) {
    try {
      const fileData = await fs.readFile(filePath, 'utf-8');
      const parsedData = JSON.parse(fileData);
      console.warn(`[${new Date().toLocaleString('id-ID')}] [Fallback Cache] Menampilkan cache tersimpan karena sync gagal: ${syncErr.message || syncErr}`);
      return parsedData;
    } catch (_) {
      throw syncErr;
    }
  }
};

/**
 * Helper: menentukan path file cache precomputed
 */
const getPrecomputedFilePath = (dirPath: string, tahun: string, instansi: string, satker?: string) => {
  const fileName = satker
    ? `dashboard_precomputed_${tahun}_${instansi}_satker_${satker}.json`
    : `dashboard_precomputed_${tahun}_${instansi}.json`;
  return path.resolve(dirPath, fileName);
};

/**
 * Get precomputed dashboard data
 */
export const getDashboardPrecomputed = async (tahun: string, instansi: string, jenis?: string, view?: string, eselon?: string, satker?: string) => {
  const cacheKey = `dashboard_precomputed_${tahun}_${instansi}_${jenis}_${view}_${eselon}_${satker}`;
  const dirPath = getDataDir();
  const filePath = getPrecomputedFilePath(dirPath, tahun, instansi, satker);
  const activeFilePath = async () => {
    try {
      return { path: filePath, stat: await fs.stat(filePath) };
    } catch (err: any) {
      if (satker && err.code === 'ENOENT') {
        const fallbackPath = path.resolve(dirPath, `dashboard_precomputed_${tahun}_${instansi}.json`);
        return { path: fallbackPath, stat: await fs.stat(fallbackPath) };
      }
      throw err;
    }
  };
  
  if (memoryCache[cacheKey]) {
    try {
      const { stat } = await activeFilePath();
      const cachedMtime = memoryCacheMtime[cacheKey] || 0;
      if (stat.mtimeMs <= cachedMtime) {
        console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - RAM] Dashboard Precomputed ${tahun} ${instansi}`);
        return memoryCache[cacheKey];
      }
    } catch {
      console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - RAM] Dashboard Precomputed ${tahun} ${instansi}`);
      return memoryCache[cacheKey];
    }
  }

  try {
    const resolved = await activeFilePath();
    const fileData = await fs.readFile(resolved.path, 'utf-8');
    const parsedData = JSON.parse(fileData);
    
    memoryCache[cacheKey] = parsedData;
    memoryCacheMtime[cacheKey] = resolved.stat.mtimeMs;
    console.log(`[${new Date().toLocaleString('id-ID')}] [Cache Hit - File] Dashboard Precomputed`);
    return parsedData;
  } catch (error: any) {
    if (error.code !== 'ENOENT') {
      console.error(`[${new Date().toLocaleString('id-ID')}] Error reading cache file ${filePath}:`, error);
    }
  }

  // Fetch from API
  console.log(`[${new Date().toLocaleString('id-ID')}] Fetching dashboard precomputed data for ${tahun} - ${instansi}...`);
  try {
    const config = getRuntimeConfigSafe();
    const token = config.apiDataToken;
    const baseUrl = getInaprocBaseUrl();

    const response: any = await fetchWithRetry(`${baseUrl}/dashboard/profil/precomputed`, {
      params: { tahun, instansi, jenis: jenis || config.apiDataJenis || '1', view, eselon, satker },
      headers: {
        'Authorization': `Bearer ${token}`,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'Referer': 'https://data.inaproc.id/',
        'Origin': 'https://data.inaproc.id'
      }
    }, 'dashboard-precomputed');
    
    try {
      await fs.mkdir(dirPath, { recursive: true });
      await fs.writeFile(filePath, JSON.stringify(response, null, 2), 'utf-8');
      const stat = await fs.stat(filePath);
      memoryCacheMtime[cacheKey] = stat.mtimeMs;
    } catch (fsError) {
      console.warn(`[${new Date().toLocaleString('id-ID')}] Could not write dashboard cache to file in production:`, fsError);
    }
    
    memoryCache[cacheKey] = response;
    return response;
  } catch (error: any) {
    console.error(`[${new Date().toLocaleString('id-ID')}] Error fetching dashboard precomputed:`, error);
    throw makeHttpError(500, `Failed to fetch dashboard data: ${error.message || 'Unknown error'}`);
  }
};

/**
 * Synchronize dashboard precomputed data from API and update file & RAM cache (called by cron)
 */
export const syncDashboardPrecomputed = async (tahun: string, instansiParam?: string) => {
  const config = getRuntimeConfigSafe();
  const baseUrl = getInaprocBaseUrl();
  const token = config.apiDataToken;
  const instansi = instansiParam || config.apiDataKodeKlpd || 'K22';
  const jenis = config.apiDataJenis || '1';
  const dirPath = getDataDir();

  console.log(`[${new Date().toLocaleString('id-ID')}] [Dashboard Sync] Memulai sinkronisasi precomputed data untuk ${tahun} - ${instansi}...`);
  await fs.mkdir(dirPath, { recursive: true });

  const targets = [
    // 1. Publik / Instansi aggregate
    {
      params: { tahun, instansi, jenis, view: 'Nilai' },
      filePath: getPrecomputedFilePath(dirPath, tahun, instansi),
      cacheKeyPrefix: `dashboard_precomputed_${tahun}_${instansi}_${jenis}_Nilai`
    },
    // 2. Satker internal (427950)
    {
      params: { tahun, instansi, jenis, eselon: '00', satker: '427950' },
      filePath: getPrecomputedFilePath(dirPath, tahun, instansi, '427950'),
      cacheKeyPrefix: `dashboard_precomputed_${tahun}_${instansi}_${jenis}_undefined_00_427950`
    }
  ];

  // Invalidate matching RAM cache keys
  for (const key of Object.keys(memoryCache)) {
    if (key.startsWith(`dashboard_precomputed_${tahun}_${instansi}`)) {
      delete memoryCache[key];
      delete memoryCacheMtime[key];
    }
  }

  let successCount = 0;
  let lastTargetError: Error | null = null;
  for (const target of targets) {
    try {
      const response: any = await fetchWithRetry(`${baseUrl}/dashboard/profil/precomputed`, {
        params: target.params,
        headers: {
          'Authorization': `Bearer ${token}`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          'Referer': 'https://data.inaproc.id/',
          'Origin': 'https://data.inaproc.id'
        }
      }, `sync:dashboard/profil-precomputed`);

      await fs.writeFile(target.filePath, JSON.stringify(response, null, 2), 'utf-8');
      memoryCache[target.cacheKeyPrefix] = response;
      memoryCacheMtime[target.cacheKeyPrefix] = Date.now();
      successCount++;
      console.log(`[${new Date().toLocaleString('id-ID')}] [Dashboard Sync] Berhasil memperbarui ${path.basename(target.filePath)}`);
    } catch (err: any) {
      lastTargetError = err;
      console.error(`[${new Date().toLocaleString('id-ID')}] [Dashboard Sync] Gagal memperbarui ${path.basename(target.filePath)}:`, err.message || err);
    }
  }

  if (successCount === 0) {
    throw new Error(`Gagal menyinkronkan data dashboard precomputed untuk tahun ${tahun}${lastTargetError?.message ? `: ${lastTargetError.message}` : ''}`);
  }

  return { success: true, count: successCount };
};

/**
 * Get overall system statistics for cache and JSON storage
 */
export const getSystemStats = async () => {
  const dirPath = getDataDir();
  
  let totalFiles = 0;
  let totalSize = 0;

  const getFiles = async (dir: string) => {
    try {
      const dirents = await fs.readdir(dir, { withFileTypes: true });
      for (const dirent of dirents) {
        const res = path.resolve(dir, dirent.name);
        if (dirent.isDirectory()) {
          await getFiles(res);
        } else if (res.endsWith('.json')) {
          totalFiles++;
          const stats = await fs.stat(res);
          totalSize += stats.size;
        }
      }
    } catch (e) {
      // Directory might not exist or error reading
    }
  };

  await getFiles(dirPath);

  // Estimate memory size of the cache object
  let ramSize = 0;
  try {
     const str = JSON.stringify(memoryCache);
     ramSize = Buffer.byteLength(str, 'utf8');
  } catch(e) {
     console.error('Error estimating memory cache size', e);
  }

  return {
    totalFiles,
    totalSizeBytes: totalSize,
    ramSizeBytes: ramSize
  };
};
