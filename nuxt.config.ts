import { customTheme } from './themes/maz-theme'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  app: {
    head: {
      title: 'Pengadaan Dashboard',
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap' }
      ]
    }
  },
  css: ['~/assets/css/main.css'],
  modules: [
    '@maz-ui/nuxt',
    '@nuxtjs/tailwindcss'
  ],
  alias: {
    'dayjs': 'dayjs/esm/'
  },
  mazUi: {
    theme: {
      preset: customTheme,
      strategy: 'hybrid',
      darkModeStrategy: 'class',
    }
  },
  build: {
    transpile: ['dayjs', 'maz-ui']
  },
  runtimeConfig: {
    apiDataToken: process.env.API_DATA_TOKEN,
    apiDataKodeKlpd: process.env.API_DATA_KODE_KLPD,
    apiDataJenis: process.env.API_DATA_JENIS || '1',
    inprocApi: process.env.INPROC_API || 'https://data.inaproc.id/api/v1',
    cronSecret: process.env.CRON_SECRET || '',
    jwtSecret: process.env.JWT_SECRET,
    public: {
      namaInstansi: process.env.NUXT_PUBLIC_NAMA_INSTANSI || 'Kementerian Pendayagunaan Aparatur Negara dan Reformasi Birokrasi',
      maintenanceMode: process.env.NUXT_PUBLIC_MAINTENANCE_MODE === 'true',
      maintenanceTitle: process.env.NUXT_PUBLIC_MAINTENANCE_TITLE || 'Sistem Sedang Dalam Pemeliharaan',
      maintenanceMessage: process.env.NUXT_PUBLIC_MAINTENANCE_MESSAGE || 'Kami sedang melakukan pembaruan dan peningkatan kualitas layanan Portal PBJ. Silakan kembali beberapa saat lagi.',
      maintenanceEstimatedEnd: process.env.NUXT_PUBLIC_MAINTENANCE_ESTIMATED_END || '',
    }
  }
})

