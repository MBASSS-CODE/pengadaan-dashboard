import { getDataDir } from './dataDir';
import fs from 'fs/promises';
import path from 'path';
import { pool } from './db';
import {
  buildPpkLookupIndex,
  extractLast3Digits,
  matchesMaskedName,
  normalizeNameKey,
  normalizeText,
  parsePpkKey,
  resolvePpkMasterEntry
} from './ppkMatcher';

// In-memory cache for PPK data
let ppkCache: any[] | null = null;

const normalizePpkRow = (row: any) => ({
  ...row,
  is_active: row.is_active === undefined || row.is_active === null ? true : Boolean(Number(row.is_active))
});

/**
 * Load PPK master data from Database
 */
export const loadPpkMaster = async (): Promise<any[]> => {
  if (process.env.USE_DEMO_DATA === 'true') {
    try {
      const raw = await fs.readFile(path.resolve(getDataDir(), 'ppk_master.json'), 'utf-8');
      ppkCache = (JSON.parse(raw) || []).map(normalizePpkRow);
      return ppkCache || [];
    } catch (e) {
      console.error('Failed to load PPK Master from JSON:', e);
      return [];
    }
  }

  try {
    const [rows] = await pool.query('SELECT * FROM ppk_master ORDER BY id ASC');
    ppkCache = (rows as any[]).map(normalizePpkRow);
    return ppkCache;
  } catch (e) {
    console.error('Failed to load PPK Master from DB:', e);
    return [];
  }
};

const formatDateTime = (isoString?: string | null) => {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    return d.toISOString().slice(0, 19).replace('T', ' ');
  } catch {
    return null;
  }
};

/**
 * Upsert PPK master data to DB (updates existing canonical ID when provided) + invalidate RAM cache
 */
export const upsertPpkMaster = async (data: any): Promise<{ id?: number }> => {
  const updatedAt = formatDateTime(data.updated_at) || formatDateTime(new Date().toISOString());
  const isActiveVal = data.is_active === undefined ? 1 : (data.is_active ? 1 : 0);

  if (data.id) {
    await pool.query(
      `UPDATE ppk_master
       SET nama_lengkap = ?,
           nip_asli = ?,
           jabatan = ?,
           unit_kerja = ?,
           telepon = ?,
           email = ?,
           is_active = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        data.nama_lengkap || null,
        data.nip_asli || null,
        data.jabatan || null,
        data.unit_kerja || null,
        data.telepon || null,
        data.email || null,
        isActiveVal,
        updatedAt,
        Number(data.id)
      ]
    );
    invalidatePpkCache();
    return { id: Number(data.id) };
  }

  const query = `
    INSERT INTO ppk_master (nip_nama_masked, nama_lengkap, nip_asli, jabatan, unit_kerja, telepon, email, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      nama_lengkap = VALUES(nama_lengkap),
      nip_asli = VALUES(nip_asli),
      jabatan = VALUES(jabatan),
      unit_kerja = VALUES(unit_kerja),
      telepon = VALUES(telepon),
      email = VALUES(email),
      is_active = VALUES(is_active),
      updated_at = VALUES(updated_at)
  `;

  const values = [
    data.nip_nama_masked,
    data.nama_lengkap || null,
    data.nip_asli || null,
    data.jabatan || null,
    data.unit_kerja || null,
    data.telepon || null,
    data.email || null,
    isActiveVal,
    formatDateTime(data.created_at) || updatedAt,
    updatedAt
  ];
  const [res]: any = await pool.query(query, values);
  invalidatePpkCache();
  return { id: res?.insertId ? Number(res.insertId) : undefined };
};

/**
 * Update only the active/archive status of a PPK master record
 */
export const setPpkActiveStatus = async (id: number, isActive: boolean): Promise<void> => {
  await pool.query('UPDATE ppk_master SET is_active = ?, updated_at = ? WHERE id = ?', [
    isActive ? 1 : 0,
    formatDateTime(new Date().toISOString()),
    Number(id)
  ]);
  invalidatePpkCache();
};

/**
 * Delete PPK master data safely (blocks if linked to any PPK user account) + invalidate RAM cache
 */
export const deletePpkMaster = async (
  identifier: string | { id?: number; nip_nama_masked?: string }
): Promise<{ deletedId?: number }> => {
  const ppkList = await loadPpkMaster();
  let target: any = null;

  if (typeof identifier === 'string') {
    target = ppkList.find((p) => p.nip_nama_masked === identifier) || { nip_nama_masked: identifier };
  } else if (identifier.id) {
    target = ppkList.find((p) => Number(p.id) === Number(identifier.id));
  } else if (identifier.nip_nama_masked) {
    const idx = buildPpkLookupIndex(ppkList);
    target =
      ppkList.find((p) => p.nip_nama_masked === identifier.nip_nama_masked) ||
      resolvePpkMasterEntry(idx, { rawKey: identifier.nip_nama_masked });
  }

  if (!target?.id) {
    const key = typeof identifier === 'string' ? identifier : identifier.nip_nama_masked;
    if (!key) return {};
    await pool.query('DELETE FROM ppk_master WHERE nip_nama_masked = ?', [key]);
    invalidatePpkCache();
    return {};
  }

  const [linkedUsers]: any = await pool.query(
    'SELECT id, username FROM users WHERE ppk_master_id = ?',
    [Number(target.id)]
  );
  if (Array.isArray(linkedUsers) && linkedUsers.length > 0) {
    const usernames = linkedUsers.map((u: any) => u.username).join(', ');
    throw new Error(`PPK masih tertaut ke akun login (${usernames}). Lepaskan tautan akun terlebih dahulu atau nonaktifkan/arsipkan PPK.`);
  }

  await pool.query('DELETE FROM ppk_master WHERE id = ?', [Number(target.id)]);
  invalidatePpkCache();
  return { deletedId: Number(target.id) };
};

export interface CanonicalPpkCandidate {
  canonicalKey: string;
  displayNama: string;
  nipMasked: string;
  last3: string;
  aliases: string[];
  sources: string[];
  packetCount: number;
  matchedMasterId: number | null;
}

interface RawPpkOccurrence {
  rawKey: string;
  rawVariants: Set<string>;
  nipPart: string;
  namaPart: string;
  last3: string;
  isNameMasked: boolean;
  count: number;
  sources: Set<string>;
}

/**
 * Extract canonical (deduplicated) PPK candidates from a year's raw RUP & Pencatatan sources.
 * Groups masked, unmasked, case, and non-breaking-space variants of the same person into 1 entry.
 */
export const extractCanonicalPpk = async (
  tahun: string,
  ppkMasterList?: any[]
): Promise<CanonicalPpkCandidate[]> => {
  const sources: Array<{ file: string; label: string }> = [
    { file: `rup/paket-penyedia_${tahun}.json`, label: 'RUP Penyedia' },
    { file: `rup/paket-swakelola_${tahun}.json`, label: 'RUP Swakelola' },
    { file: `tender/pencatatan-non-tender_${tahun}.json`, label: 'Pencatatan Non-Tender' },
    { file: `tender/pencatatan-swakelola_${tahun}.json`, label: 'Pencatatan Swakelola' }
  ];

  const occurrences = new Map<string, RawPpkOccurrence>();

  for (const src of sources) {
    const filePath = path.resolve(getDataDir(), src.file);
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const data: any = JSON.parse(raw);
      const dataArray = Array.isArray(data) ? data : (data?.data && Array.isArray(data.data) ? data.data : []);

      for (const d of dataArray) {
        const parsed = parsePpkKey(undefined, d?.nip_ppk, d?.nama_ppk);
        if (!parsed.canonicalCombined) continue;

        const mapKey = `${parsed.last3}::${normalizeNameKey(parsed.namaPart) || parsed.nipPart.toLowerCase()}`;
        const existing = occurrences.get(mapKey);
        if (existing) {
          existing.count += 1;
          existing.sources.add(src.label);
          existing.rawVariants.add(parsed.canonicalCombined);
          const hasMixedCase = /[a-z]/.test(parsed.namaPart) && /[A-Z]/.test(parsed.namaPart);
          const existingAllSameCase = !(/[a-z]/.test(existing.namaPart) && /[A-Z]/.test(existing.namaPart));
          if (hasMixedCase && existingAllSameCase) {
            existing.namaPart = parsed.namaPart;
            existing.rawKey = parsed.canonicalCombined;
          }
        } else {
          occurrences.set(mapKey, {
            rawKey: parsed.canonicalCombined,
            rawVariants: new Set([parsed.canonicalCombined]),
            nipPart: parsed.nipPart,
            namaPart: parsed.namaPart,
            last3: parsed.last3,
            isNameMasked: parsed.isNameMasked,
            count: 1,
            sources: new Set([src.label])
          });
        }
      }
    } catch {
      // File might not exist yet, ignore
    }
  }

  const masterIndex = ppkMasterList?.length ? buildPpkLookupIndex(ppkMasterList) : null;
  const groups: Array<{
    canonicalKey: string;
    displayNama: string;
    nipMasked: string;
    last3: string;
    nameKey: string;
    isMaskedOnly: boolean;
    aliases: Set<string>;
    sources: Set<string>;
    packetCount: number;
    matchedMaster: any | null;
  }> = [];

  const allOccurrences = [...occurrences.values()];
  const unmaskedList = allOccurrences.filter((o) => !o.isNameMasked && o.namaPart);
  const maskedList = allOccurrences.filter((o) => o.isNameMasked || !o.namaPart);

  // 1. Seed groups with unmasked occurrences (also resolve against DB master if available)
  for (const occ of unmaskedList) {
    const matchedMaster = masterIndex
      ? resolvePpkMasterEntry(masterIndex, { rawKey: occ.rawKey, nip: occ.nipPart, nama: occ.namaPart })
      : null;
    const nk = normalizeNameKey(occ.namaPart);

    const existingGroup = groups.find((g) => {
      if (matchedMaster?.id && g.matchedMaster?.id === matchedMaster.id) return true;
      if (g.nameKey === nk && (!occ.last3 || !g.last3 || occ.last3 === g.last3)) return true;
      return false;
    });

    if (existingGroup) {
      for (const v of occ.rawVariants) existingGroup.aliases.add(v);
      for (const s of occ.sources) existingGroup.sources.add(s);
      existingGroup.packetCount += occ.count;
    } else {
      groups.push({
        canonicalKey: occ.rawKey,
        displayNama: matchedMaster?.nama_lengkap ? normalizeText(matchedMaster.nama_lengkap) : occ.namaPart,
        nipMasked: occ.nipPart,
        last3: occ.last3 || extractLast3Digits(matchedMaster?.nip_asli),
        nameKey: nk,
        isMaskedOnly: false,
        aliases: new Set(occ.rawVariants),
        sources: new Set(occ.sources),
        packetCount: occ.count,
        matchedMaster
      });
    }
  }

  // 2. Fold masked occurrences into matching unmasked groups or DB-resolved groups
  for (const occ of maskedList) {
    const matchedMaster = masterIndex
      ? resolvePpkMasterEntry(masterIndex, { rawKey: occ.rawKey, nip: occ.nipPart, nama: occ.namaPart })
      : null;

    let targetGroup = matchedMaster?.id
      ? groups.find((g) => g.matchedMaster?.id === matchedMaster.id)
      : undefined;

    if (!targetGroup && occ.namaPart) {
      const patternCandidates = groups.filter((g) => {
        if (occ.last3 && g.last3 && occ.last3 !== g.last3) return false;
        return matchesMaskedName(occ.namaPart, g.displayNama) || matchesMaskedName(occ.namaPart, g.nameKey);
      });
      if (patternCandidates.length === 1) {
        targetGroup = patternCandidates[0];
      }
    }

    if (targetGroup) {
      for (const v of occ.rawVariants) targetGroup.aliases.add(v);
      for (const s of occ.sources) targetGroup.sources.add(s);
      targetGroup.packetCount += occ.count;
    } else {
      groups.push({
        canonicalKey: matchedMaster?.nip_nama_masked || occ.rawKey,
        displayNama: matchedMaster?.nama_lengkap ? normalizeText(matchedMaster.nama_lengkap) : occ.namaPart,
        nipMasked: occ.nipPart,
        last3: occ.last3 || extractLast3Digits(matchedMaster?.nip_asli),
        nameKey: matchedMaster?.nama_lengkap ? normalizeNameKey(matchedMaster.nama_lengkap) : normalizeNameKey(occ.namaPart),
        isMaskedOnly: !matchedMaster?.nama_lengkap,
        aliases: new Set(occ.rawVariants),
        sources: new Set(occ.sources),
        packetCount: occ.count,
        matchedMaster
      });
    }
  }

  return groups.map((g) => ({
    canonicalKey: g.canonicalKey,
    displayNama: g.displayNama,
    nipMasked: g.nipMasked,
    last3: g.last3,
    aliases: [...g.aliases],
    sources: [...g.sources],
    packetCount: g.packetCount,
    matchedMasterId: g.matchedMaster?.id ? Number(g.matchedMaster.id) : null
  }));
};

/**
 * Get unique PPK identifiers from various data sources (RUP and Pencatatan)
 */
export const extractUniquePpk = async (tahun: string): Promise<string[]> => {
  const ppkMasterList = await loadPpkMaster().catch(() => []);
  const canonical = await extractCanonicalPpk(tahun, ppkMasterList);
  return canonical.map((c) => c.canonicalKey);
};

/**
 * Invalidate RAM cache (called when file changes externally)
 */
export const invalidatePpkCache = () => {
  ppkCache = null;
};

/**
 * Check if RUP penyedia file exists for a given year
 */
export const checkRupExists = async (tahun: string): Promise<boolean> => {
  const filePath = path.resolve(getDataDir(), `rup/paket-penyedia_${tahun}.json`);
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};
