import { loadPpkMaster, extractCanonicalPpk, checkRupExists } from '../../utils/ppkManager';
import { buildPpkLookupIndex, isNumericNip, normalizeText, resolvePpkMasterEntry } from '../../utils/ppkMatcher';
import { getUsers } from '../../utils/userManager';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const tahun = (query.tahun as string) || new Date().getFullYear().toString();
  const includeAllActiveDb = query.include_all_active_db === '1' || query.include_all_active_db === 'true';

  try {
    const [ppkList, rupThisYearExists, allUsers] = await Promise.all([
      loadPpkMaster(),
      checkRupExists(tahun),
      getUsers().catch(() => [])
    ]);

    const canonicalYearPpk = await extractCanonicalPpk(tahun, ppkList);

    const accountsByPpkId = new Map<number, Array<{ id: string; username: string }>>();
    for (const u of allUsers) {
      if (u.role === 'ppk' && u.ppk_master_id) {
        const pid = Number(u.ppk_master_id);
        if (!accountsByPpkId.has(pid)) accountsByPpkId.set(pid, []);
        accountsByPpkId.get(pid)!.push({ id: u.id, username: u.username });
      }
    }

    const masterIndex = buildPpkLookupIndex(ppkList);
    const matchedDbIds = new Set<number>();

    const activeItems: any[] = [];
    const archivedItems: any[] = [];

    const buildPpkViewRow = (
      existing: any | null,
      cand: {
        canonicalKey: string;
        displayNama: string;
        aliases: string[];
        sources: string[];
        packetCount: number;
        inSelectedYear: boolean;
      }
    ) => {
      const pid = existing?.id ? Number(existing.id) : null;
      const cleanFullName = normalizeText(existing?.nama_lengkap);
      const cleanNip = normalizeText(existing?.nip_asli);
      const isActive = existing ? Boolean(existing.is_active) : true;
      const nipWarning =
        cleanNip && !isNumericNip(cleanNip)
          ? 'NIP Asli belum berupa angka (NIP 18 digit)'
          : null;

      return {
        id: pid,
        nip_nama_masked: existing?.nip_nama_masked || cand.canonicalKey,
        display_key: cand.canonicalKey,
        display_name: cleanFullName || cand.displayNama || cand.canonicalKey,
        aliases: cand.aliases,
        sources: cand.sources,
        packet_count: cand.packetCount,
        nama_lengkap: cleanFullName,
        nip_asli: cleanNip,
        jabatan: normalizeText(existing?.jabatan),
        unit_kerja: normalizeText(existing?.unit_kerja),
        telepon: normalizeText(existing?.telepon),
        email: normalizeText(existing?.email),
        is_active: isActive,
        is_completed: Boolean(cleanFullName && !cleanFullName.includes('*')),
        is_in_db: Boolean(existing),
        is_in_selected_year: cand.inSelectedYear,
        _archive_reason: !isActive ? 'archived' : (!cand.inSelectedYear ? 'other_year' : null),
        nip_warning: nipWarning,
        linked_accounts: pid ? (accountsByPpkId.get(pid) || []) : [],
        created_at: existing?.created_at || null,
        updated_at: existing?.updated_at || null
      };
    };

    for (const cand of canonicalYearPpk) {
      let existing = cand.matchedMasterId
        ? ppkList.find((p: any) => Number(p.id) === cand.matchedMasterId)
        : null;
      if (!existing) {
        existing = resolvePpkMasterEntry(masterIndex, {
          rawKey: cand.canonicalKey,
          nip: cand.nipMasked,
          nama: cand.displayNama
        });
      }

      if (existing?.id) {
        matchedDbIds.add(Number(existing.id));
      }

      const row = buildPpkViewRow(existing, {
        canonicalKey: cand.canonicalKey,
        displayNama: cand.displayNama,
        aliases: cand.aliases,
        sources: cand.sources,
        packetCount: cand.packetCount,
        inSelectedYear: true
      });

      if (row.is_active) {
        activeItems.push(row);
      } else {
        archivedItems.push(row);
      }
    }

    // Pisahkan PPK di DB yang tidak muncul pada paket tahun ini ke arsip/histori (tetap terjaga FK & merge tahun lain)
    for (const p of ppkList) {
      const pid = Number(p.id);
      if (matchedDbIds.has(pid)) continue;

      const row = buildPpkViewRow(p, {
        canonicalKey: normalizeText(p.nip_nama_masked),
        displayNama: normalizeText(p.nama_lengkap || p.nip_nama_masked),
        aliases: p.nip_nama_masked ? [normalizeText(p.nip_nama_masked)] : [],
        sources: [],
        packetCount: 0,
        inSelectedYear: false
      });

      if (includeAllActiveDb && row.is_active) {
        activeItems.push(row);
      } else {
        archivedItems.push(row);
      }
    }

    const byNameSort = (a: any, b: any) =>
      String(a.display_name || '').localeCompare(String(b.display_name || ''), 'id');
    activeItems.sort(byNameSort);
    archivedItems.sort(byNameSort);

    const missingRupYears = !rupThisYearExists ? [tahun] : [];

    return {
      success: true,
      tahun,
      data: activeItems,
      archived: archivedItems,
      meta: {
        totalFromApi: activeItems.length,
        totalCompleted: activeItems.filter((p) => p.is_completed).length,
        totalIncomplete: activeItems.filter((p) => !p.is_completed).length,
        totalArchived: archivedItems.length,
        totalInDb: ppkList.length,
        missingRupYears
      },
      warning: missingRupYears.length > 0
        ? `Referensi data RUP untuk tahun ${missingRupYears.join(' dan ')} belum diekstrak. Silakan ekstrak data RUP terlebih dahulu.`
        : null
    };
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: error.message });
  }
});
