import { regenerateCronToken } from '../../utils/cronManager';

export default defineEventHandler(async () => {
  try {
    const tokenInfo = await regenerateCronToken();
    return {
      success: true,
      message:
        tokenInfo.source === 'env'
          ? 'Token menggunakan variabel environment CRON_SECRET (hapus CRON_SECRET jika ingin memakai token acak dinamis).'
          : 'Token webhook cron berhasil diperbarui.',
      data: tokenInfo,
    };
  } catch (error: any) {
    return {
      success: false,
      message: error.message || 'Gagal memperbarui token cron',
    };
  }
});
