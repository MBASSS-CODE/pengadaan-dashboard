export const normalizeText = (val?: string | null): string => {
  if (!val) return '';
  return String(val).replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, ' ').trim();
};

export const stripAcademicTitle = (name?: string | null): string => {
  if (!name) return '';
  // Hapus gelar di belakang koma, misal "Nisa Nurrela, A.Md." -> "Nisa Nurrela"
  return normalizeText(String(name).split(',')[0]);
};

export const normalizeNameKey = (name?: string | null): string => {
  return stripAcademicTitle(name).toLowerCase();
};

const wordMatchesPattern = (aWord: string, bWord: string): boolean => {
  if (!aWord || !bWord || aWord.length !== bWord.length) return false;
  if (aWord[0] !== bWord[0]) return false;
  for (let i = 1; i < aWord.length; i++) {
    const ca = aWord[i];
    const cb = bWord[i];
    if (ca !== '*' && cb !== '*' && ca !== cb) return false;
  }
  return true;
};

export const matchesMaskedName = (maskedName?: string | null, fullName?: string | null): boolean => {
  const mWords = normalizeNameKey(maskedName).split(' ').filter(Boolean);
  const fWords = normalizeNameKey(fullName).split(' ').filter(Boolean);
  if (mWords.length === 0 || mWords.length !== fWords.length) return false;
  return mWords.every((mw, idx) => wordMatchesPattern(mw, fWords[idx]!));
};

export interface ParsedPpkKey {
  rawKey: string;
  nipPart: string;
  namaPart: string;
  canonicalCombined: string;
  last3: string;
  isNameMasked: boolean;
  isNipNumeric: boolean;
}

export const extractLast3Digits = (val?: string | null): string => {
  const digits = normalizeText(val).replace(/\D/g, '');
  return digits.length >= 3 ? digits.slice(-3) : '';
};

export const isNumericNip = (val?: string | null): boolean => {
  return /^\d{8,}$/.test(normalizeText(val));
};

export const parsePpkKey = (
  rawKey?: string | null,
  rawNip?: string | null,
  rawNama?: string | null
): ParsedPpkKey => {
  const cleanKey = normalizeText(rawKey);
  let nipPart = normalizeText(rawNip);
  let namaPart = normalizeText(rawNama);

  if (!nipPart && !namaPart && cleanKey) {
    const sepIdx = cleanKey.indexOf(' - ');
    if (sepIdx !== -1) {
      const left = cleanKey.slice(0, sepIdx).trim();
      const right = cleanKey.slice(sepIdx + 3).trim();
      if (/[0-9*]/.test(left)) {
        nipPart = left;
        namaPart = right;
      } else {
        namaPart = cleanKey;
      }
    } else if (/^[\d*\s]+$/.test(cleanKey) && /[0-9*]/.test(cleanKey)) {
      nipPart = cleanKey;
    } else {
      namaPart = cleanKey;
    }
  }

  const canonicalCombined =
    nipPart && namaPart ? `${nipPart} - ${namaPart}` : nipPart || namaPart || cleanKey;
  const last3 = extractLast3Digits(nipPart);
  return {
    rawKey: cleanKey || canonicalCombined,
    nipPart,
    namaPart,
    canonicalCombined,
    last3,
    isNameMasked: namaPart.includes('*'),
    isNipNumeric: isNumericNip(nipPart)
  };
};

export interface PpkIndexedEntry {
  entry: any;
  parsed: ParsedPpkKey;
  last3: string;
  nipAsliNorm: string;
  hasNumericNipAsli: boolean;
  nameKeys: string[];
  allNames: string[];
}

export interface PpkLookupIndex {
  byExactMaskedNorm: Map<string, any>;
  byNipAsli: Map<string, any>;
  byNameKey: Map<string, PpkIndexedEntry[]>;
  entries: PpkIndexedEntry[];
}

const isBetterPpkEntry = (candidate: any, current: any): boolean => {
  if (!current) return true;
  const candScore =
    (candidate?.is_active !== false && candidate?.is_active !== 0 ? 4 : 0) +
    (candidate?.nama_lengkap ? 2 : 0) +
    (candidate?.jabatan ? 1 : 0);
  const currScore =
    (current?.is_active !== false && current?.is_active !== 0 ? 4 : 0) +
    (current?.nama_lengkap ? 2 : 0) +
    (current?.jabatan ? 1 : 0);
  return candScore > currScore;
};

/**
 * Membangun indeks pencarian kanonik dari baris tabel ppk_master.
 */
export const buildPpkLookupIndex = (ppkList: any[]): PpkLookupIndex => {
  const byExactMaskedNorm = new Map<string, any>();
  const byNipAsli = new Map<string, any>();
  const byNameKey = new Map<string, PpkIndexedEntry[]>();
  const entries: PpkIndexedEntry[] = [];

  for (const entry of ppkList || []) {
    if (!entry) continue;
    const parsed = parsePpkKey(entry.nip_nama_masked);
    const nipAsliNorm = normalizeText(entry.nip_asli).toLowerCase();
    const hasNumericNipAsli = isNumericNip(entry.nip_asli);
    const last3 = extractLast3Digits(entry.nip_asli) || parsed.last3;

    const exactKey = parsed.canonicalCombined.toLowerCase();
    if (exactKey && isBetterPpkEntry(entry, byExactMaskedNorm.get(exactKey))) {
      byExactMaskedNorm.set(exactKey, entry);
    }
    const rawMaskedLower = normalizeText(entry.nip_nama_masked).toLowerCase();
    if (rawMaskedLower && isBetterPpkEntry(entry, byExactMaskedNorm.get(rawMaskedLower))) {
      byExactMaskedNorm.set(rawMaskedLower, entry);
    }

    if (hasNumericNipAsli && isBetterPpkEntry(entry, byNipAsli.get(nipAsliNorm))) {
      byNipAsli.set(nipAsliNorm, entry);
    }

    const allNames: string[] = [];
    const nameKeysSet = new Set<string>();
    const addName = (n?: string | null) => {
      const clean = normalizeText(n);
      if (!clean || clean.includes('*')) return;
      allNames.push(clean);
      const nk = normalizeNameKey(clean);
      if (nk) nameKeysSet.add(nk);
    };

    addName(entry.nama_lengkap);
    addName(parsed.namaPart);
    if (!hasNumericNipAsli && nipAsliNorm && !nipAsliNorm.includes('*')) {
      addName(entry.nip_asli);
    }

    const indexed: PpkIndexedEntry = {
      entry,
      parsed,
      last3,
      nipAsliNorm,
      hasNumericNipAsli,
      nameKeys: [...nameKeysSet],
      allNames
    };
    entries.push(indexed);

    for (const nk of indexed.nameKeys) {
      if (!byNameKey.has(nk)) byNameKey.set(nk, []);
      byNameKey.get(nk)!.push(indexed);
    }
  }

  return { byExactMaskedNorm, byNipAsli, byNameKey, entries };
};

const pickBestEntry = (candidates: PpkIndexedEntry[]): any => {
  if (candidates.length === 0) return null;
  let best = candidates[0]!.entry;
  for (let i = 1; i < candidates.length; i++) {
    if (isBetterPpkEntry(candidates[i]!.entry, best)) {
      best = candidates[i]!.entry;
    }
  }
  return best;
};

/**
 * Mencocokkan identitas PPK mentah (masked, unmasked, non-breaking space, atau NIP)
 * ke satu baris kanonik ppk_master tanpa bentrok antar-PPK berakhiran NIP sama.
 */
export const resolvePpkMasterEntry = (
  index: PpkLookupIndex,
  input: { rawKey?: string | null; nip?: string | null; nama?: string | null }
): any | null => {
  const parsed = parsePpkKey(input.rawKey, input.nip, input.nama);
  if (!parsed.canonicalCombined && !parsed.namaPart && !parsed.nipPart) return null;

  const exactLower = parsed.canonicalCombined.toLowerCase();
  if (exactLower && index.byExactMaskedNorm.has(exactLower)) {
    return index.byExactMaskedNorm.get(exactLower);
  }

  if (parsed.isNipNumeric) {
    const byNip = index.byNipAsli.get(parsed.nipPart.toLowerCase());
    if (byNip) return byNip;
  }

  const compatibilityFilter = (item: PpkIndexedEntry): boolean => {
    if (parsed.isNipNumeric && item.hasNumericNipAsli && item.nipAsliNorm !== parsed.nipPart.toLowerCase()) {
      return false;
    }
    if (parsed.last3 && item.last3 && parsed.last3 !== item.last3) {
      return false;
    }
    return true;
  };

  if (parsed.namaPart && !parsed.isNameMasked) {
    const nk = normalizeNameKey(parsed.namaPart);
    if (nk && index.byNameKey.has(nk)) {
      const candidates = index.byNameKey.get(nk)!.filter(compatibilityFilter);
      if (candidates.length > 0) return pickBestEntry(candidates);
    }
  }

  if (parsed.namaPart) {
    const patternMatches = index.entries.filter((item) => {
      if (!compatibilityFilter(item)) return false;
      if (parsed.isNameMasked) {
        if (item.allNames.some((full) => matchesMaskedName(parsed.namaPart, full))) return true;
        return Boolean(item.parsed.namaPart && matchesMaskedName(parsed.namaPart, item.parsed.namaPart));
      }
      return Boolean(
        item.parsed.namaPart &&
          item.parsed.isNameMasked &&
          matchesMaskedName(item.parsed.namaPart, parsed.namaPart)
      );
    });

    if (patternMatches.length > 0) {
      const distinctNames = new Set(
        patternMatches.map((m) => m.nameKeys[0] || normalizeNameKey(m.parsed.namaPart))
      );
      if (distinctNames.size === 1) {
        return pickBestEntry(patternMatches);
      }
    }
  }

  return null;
};

export interface ResolvedPpkIdentity {
  ppkMasterId: number;
  namaLengkap: string;
  nipAsli: string;
  jabatan: string;
  unitKerja: string;
  telepon: string;
  email: string;
  nipAsliSet: Set<string>;
  nipSuffixes: Set<string>;
  normalizedNames: Set<string>;
  maskedKeys: Set<string>;
  allMasterNames: string[];
}

interface PpkFieldCandidates {
  nipUnmasked?: Array<string | null | undefined>;
  maskedKeys?: Array<string | null | undefined>;
  names?: Array<string | null | undefined>;
  nipMasked?: string | null | undefined;
  nameMasked?: string | null | undefined;
}

const matchesPpkCandidates = (
  identity: ResolvedPpkIdentity,
  c: PpkFieldCandidates
): boolean => {
  // 1. Cek NIP asli (unmasked) terlebih dahulu. Jika ada NIP eksplisit milik orang lain, langsung tolak.
  for (const rawNip of c.nipUnmasked || []) {
    const nip = normalizeText(rawNip);
    if (!nip || nip.includes('*')) continue;
    const nipLower = nip.toLowerCase();
    if (identity.nipAsliSet.has(nipLower)) return true;
    // Jika row memiliki NIP numerik valid yang berbeda dari NIP PPK ini, pastikan tidak bocor ke PPK ini
    if (isNumericNip(nip)) return false;
  }

  // 2. Cek kecocokan nama unmasked (mengabaikan gelar akademik & non-breaking space)
  let sawUnmaskedName = false;
  for (const rawName of c.names || []) {
    const clean = normalizeText(rawName);
    if (!clean || clean === '-' || clean.includes('*')) continue;
    sawUnmaskedName = true;
    const nk = normalizeNameKey(clean);
    if (nk && identity.normalizedNames.has(nk)) {
      return true;
    }
  }
  // Jika tersedia nama unmasked yang jelas dan bukan milik PPK ini, tolak
  if (sawUnmaskedName) {
    return false;
  }

  // 3. Cek string nip_nama_masked persis
  for (const rawMasked of c.maskedKeys || []) {
    const m = normalizeText(rawMasked).toLowerCase();
    if (m && identity.maskedKeys.has(m)) {
      return true;
    }
  }

  // 4. Cek nama masked (misal "n*** n******") HANYA jika unik terhadap seluruh master PPK
  const maskedName = normalizeText(c.nameMasked);
  if (maskedName && maskedName.includes('*')) {
    const nipSuffix = extractLast3Digits(c.nipMasked);
    if (nipSuffix && identity.nipSuffixes.size > 0 && !identity.nipSuffixes.has(nipSuffix)) {
      return false;
    }

    const matchingMasterNames = identity.allMasterNames.filter((full) =>
      matchesMaskedName(maskedName, full)
    );
    const uniqueNormMatches = new Set(matchingMasterNames.map((n) => normalizeNameKey(n)));
    if (
      uniqueNormMatches.size === 1 &&
      identity.normalizedNames.has([...uniqueNormMatches][0]!)
    ) {
      return true;
    }
  }

  return false;
};

export const matchesRekapPpkRow = (identity: ResolvedPpkIdentity, row: any): boolean => {
  if (!row || row.ppk_key === 'UNASSIGNED') return false;

  const ppkKey = normalizeText(row.ppk_key);
  const keyNip = ppkKey.startsWith('NIP:') ? ppkKey.slice(4) : '';
  const keyName = ppkKey.startsWith('NAME:') ? ppkKey.slice(5) : '';

  return matchesPpkCandidates(identity, {
    nipUnmasked: [row.nip_asli, keyNip],
    maskedKeys: [row.nip_nama_masked],
    names: [row.nama, keyName],
    nipMasked: row.nip_nama_masked,
    nameMasked: row.nama
  });
};

export const matchesRealisasiRow = (identity: ResolvedPpkIdentity, row: any): boolean => {
  if (!row) return false;

  return matchesPpkCandidates(identity, {
    nipUnmasked: [row.ppk_nip_asli],
    maskedKeys: [row.ppk_nip_masked],
    names: [row.nama_ppk],
    nipMasked: row.ppk_nip_masked,
    nameMasked: row.nama_ppk
  });
};

export const matchesRupRow = (identity: ResolvedPpkIdentity, row: any): boolean => {
  if (!row) return false;

  const combinedMasked =
    row.nip_ppk && row.nama_ppk ? `${normalizeText(row.nip_ppk)} - ${normalizeText(row.nama_ppk)}` : '';

  return matchesPpkCandidates(identity, {
    nipUnmasked: [row.ppk_nip_asli, row.nip_ppk],
    maskedKeys: [combinedMasked, row.nip_nama_ppk],
    names: [row.ppk_nama_lengkap, row.nama_ppk],
    nipMasked: row.nip_ppk,
    nameMasked: row.nama_ppk
  });
};
