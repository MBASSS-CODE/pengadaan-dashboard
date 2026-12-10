import { loadPpkMaster, setPpkActiveStatus, upsertPpkMaster } from '../../utils/ppkManager';
import { buildPpkLookupIndex, normalizeText, resolvePpkMasterEntry } from '../../utils/ppkMatcher';
import { triggerAutoMerge } from '../../utils/mergeManager';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  const ppkList = await loadPpkMaster();
  const masterIndex = buildPpkLookupIndex(ppkList);

  const findExisting = () => {
    if (body.id) {
      const byId = ppkList.find((p: any) => Number(p.id) === Number(body.id));
      if (byId) return byId;
    }
    if (body.nip_nama_masked) {
      const exact = ppkList.find((p: any) => normalizeText(p.nip_nama_masked) === normalizeText(body.nip_nama_masked));
      if (exact) return exact;
      return resolvePpkMasterEntry(masterIndex, { rawKey: body.nip_nama_masked });
    }
    return null;
  };

  try {
    const existingPpk = findExisting();
    const now = new Date().toISOString();

    // Handle active/archive toggle cleanly without overwriting existing profile fields
    if (body.action === 'set_active') {
      const nextActive = Boolean(body.is_active);
      if (existingPpk?.id) {
        await setPpkActiveStatus(Number(existingPpk.id), nextActive);
        return {
          success: true,
          message: nextActive ? 'PPK berhasil diaktifkan kembali' : 'PPK dipindahkan ke arsip / nonaktif',
          data: { id: Number(existingPpk.id), is_active: nextActive }
        };
      }

      const rawMasked = normalizeText(body.nip_nama_masked);
      if (!rawMasked) {
        throw createError({ statusCode: 400, statusMessage: 'nip_nama_masked atau id wajib diisi' });
      }

      const stubResult = await upsertPpkMaster({
        nip_nama_masked: rawMasked,
        nama_lengkap: normalizeText(body.nama_lengkap) || null,
        is_active: nextActive,
        created_at: now,
        updated_at: now
      });
      return {
        success: true,
        message: nextActive ? 'PPK berhasil diaktifkan' : 'PPK dipindahkan ke arsip / nonaktif',
        data: { id: stubResult.id || null, is_active: nextActive }
      };
    }

    if (!body.nip_nama_masked && !existingPpk) {
      throw createError({ statusCode: 400, statusMessage: 'nip_nama_masked is required' });
    }

    if (!body.nama_lengkap || !String(body.nama_lengkap).trim()) {
      throw createError({ statusCode: 400, statusMessage: 'nama_lengkap is required' });
    }

    const ppkData: Record<string, any> = {
      id: existingPpk?.id ? Number(existingPpk.id) : undefined,
      nip_nama_masked: existingPpk?.nip_nama_masked || normalizeText(body.nip_nama_masked),
      nama_lengkap: normalizeText(body.nama_lengkap),
      nip_asli: normalizeText(body.nip_asli),
      jabatan: normalizeText(body.jabatan),
      unit_kerja: normalizeText(body.unit_kerja),
      telepon: normalizeText(body.telepon),
      email: normalizeText(body.email),
      is_active: body.is_active === undefined ? (existingPpk ? Boolean(existingPpk.is_active) : true) : Boolean(body.is_active),
      created_at: existingPpk?.created_at || now,
      updated_at: now
    };

    const result = await upsertPpkMaster(ppkData);

    // Trigger auto-merge after PPK update
    const tahun = String(body.tahun || new Date().getFullYear());
    triggerAutoMerge(tahun, 'auto_ppk_update');

    return {
      success: true,
      message: existingPpk ? 'Data PPK berhasil diperbarui' : 'Data PPK berhasil ditambahkan',
      data: { ...ppkData, id: ppkData.id || result.id }
    };
  } catch (error: any) {
    if (error?.statusCode) throw error;
    throw createError({ statusCode: 500, statusMessage: error.message });
  }
});
