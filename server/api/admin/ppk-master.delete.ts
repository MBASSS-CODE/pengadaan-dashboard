import { deletePpkMaster } from '../../utils/ppkManager';
import { triggerAutoMerge } from '../../utils/mergeManager';

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}));
  const query = getQuery(event);

  const id = body?.id ?? query?.id;
  const nip_nama_masked = body?.nip_nama_masked ?? query?.nip_nama_masked;

  if (!id && !nip_nama_masked) {
    throw createError({ statusCode: 400, statusMessage: 'id atau nip_nama_masked wajib diisi' });
  }

  try {
    await deletePpkMaster({
      id: id ? Number(id) : undefined,
      nip_nama_masked: nip_nama_masked ? String(nip_nama_masked) : undefined
    });

    const tahun = String(body?.tahun || query?.tahun || new Date().getFullYear());
    triggerAutoMerge(tahun, 'auto_ppk_update');

    return {
      success: true,
      message: 'Data PPK berhasil dihapus'
    };
  } catch (error: any) {
    const statusCode = error?.message?.includes('tertaut ke akun login') ? 400 : 500;
    throw createError({ statusCode, statusMessage: error.message || 'Gagal menghapus data PPK' });
  }
});
