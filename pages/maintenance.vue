<template>
  <div class="maintenance-container min-h-screen bg-[color:hsl(var(--maz-background))] text-[color:hsl(var(--maz-foreground))] flex items-center justify-center p-4 relative overflow-hidden font-sans">
    <!-- Ambient Glows -->
    <div class="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl -z-10"></div>
    <div class="absolute bottom-1/4 right-1/4 w-[30rem] h-[30rem] bg-indigo-500/10 rounded-full blur-3xl -z-10"></div>
    <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36rem] h-[36rem] bg-amber-500/5 rounded-full blur-3xl -z-10"></div>

    <!-- Header Actions (Brand & Dark Mode) -->
    <div class="absolute top-6 left-6 right-6 flex justify-between items-center z-20">
      <div class="flex items-center gap-2.5">
        <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-500/20">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </div>
        <span class="text-base font-bold tracking-tight text-[color:hsl(var(--maz-foreground))]">
          Portal PBJ
        </span>
      </div>

      <button
        type="button"
        @click="toggleTheme"
        class="theme-toggle-btn"
        title="Toggle Dark Mode"
        aria-label="Toggle Dark Mode"
      >
        <svg v-if="theme === 'dark'" xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-yellow-400 transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
        <svg v-else xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 text-[color:hsl(var(--maz-foreground))] transition-transform duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
      </button>
    </div>

    <!-- Maintenance Card -->
    <div class="w-full max-w-[520px] bg-[color:hsl(var(--maz-background))] border border-[color:hsl(var(--maz-border))] p-7 md:p-10 rounded-2xl shadow-xl relative z-10 my-12 text-center backdrop-blur-md">
      <!-- Status Badge -->
      <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-semibold text-xs mb-6">
        <span class="relative flex h-2.5 w-2.5">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
        </span>
        Pemeliharaan Sistem (HTTP 503)
      </div>

      <!-- Illustration Icon -->
      <div class="mx-auto w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500/15 to-indigo-500/15 border border-blue-500/20 flex items-center justify-center mb-6">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
          <path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </div>

      <!-- Title & Message -->
      <h1 class="text-2xl md:text-3xl font-extrabold tracking-tight mb-3 text-[color:hsl(var(--maz-foreground))] leading-snug">
        {{ maintenanceTitle }}
      </h1>

      <p class="text-sm md:text-base text-[color:hsl(var(--maz-muted))] leading-relaxed mb-6">
        {{ maintenanceMessage }}
      </p>

      <!-- Optional Estimated End Time -->
      <div
        v-if="maintenanceEstimatedEnd"
        class="mb-6 p-3.5 rounded-xl bg-[color:hsl(var(--maz-foreground)_/_4%)] border border-[color:hsl(var(--maz-border))] flex items-center justify-center gap-2.5 text-sm"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span class="text-[color:hsl(var(--maz-muted))]">Estimasi selesai:</span>
        <span class="font-semibold text-[color:hsl(var(--maz-foreground))]">{{ maintenanceEstimatedEnd }}</span>
      </div>

      <!-- Refresh Action -->
      <button
        type="button"
        @click="reloadPage"
        :disabled="reloading"
        class="w-full sm:w-auto min-w-[210px] font-semibold py-2.5 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md shadow-blue-500/20 hover:shadow-lg hover:-translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 border-0 outline-none cursor-pointer disabled:opacity-60"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="h-4 w-4"
          :class="{ 'animate-spin': reloading }"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
        {{ reloading ? 'Memeriksa...' : 'Muat Ulang Halaman' }}
      </button>

      <!-- Footer -->
      <div class="mt-8 pt-5 border-t border-[color:hsl(var(--maz-border))]">
        <p class="text-xs font-medium text-[color:hsl(var(--maz-foreground))] mb-1">
          {{ namaInstansi }}
        </p>
        <p class="text-[11px] text-[color:hsl(var(--maz-muted))] leading-relaxed m-0">
          Seluruh akses dashboard dan API dihentikan sementara selama pemeliharaan berlangsung.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';

definePageMeta({
  layout: 'blank',
});

useHead({
  title: 'Pemeliharaan Sistem - Pengadaan Dashboard',
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
  ],
});

const config = useRuntimeConfig();
const namaInstansi = config.public.namaInstansi;
const maintenanceTitle = config.public.maintenanceTitle || 'Sistem Sedang Dalam Pemeliharaan';
const maintenanceMessage =
  config.public.maintenanceMessage ||
  'Kami sedang melakukan pembaruan dan peningkatan kualitas layanan Portal PBJ. Silakan kembali beberapa saat lagi.';
const maintenanceEstimatedEnd = String(config.public.maintenanceEstimatedEnd || '').trim();

const reloading = ref(false);
const theme = ref<'light' | 'dark'>('light');

const toggleTheme = () => {
  if (import.meta.client) {
    theme.value = theme.value === 'light' ? 'dark' : 'light';
    if (theme.value === 'dark') {
      document.documentElement.classList.add('dark', 'maz-is-dark');
      document.documentElement.classList.remove('maz-is-light');
    } else {
      document.documentElement.classList.remove('dark', 'maz-is-dark');
      document.documentElement.classList.add('maz-is-light');
    }
  }
};

const reloadPage = () => {
  if (import.meta.client) {
    reloading.value = true;
    window.location.href = '/';
  }
};

onMounted(() => {
  if (import.meta.client) {
    theme.value = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }
});
</script>

<style scoped>
.theme-toggle-btn {
  background: hsl(var(--maz-foreground) / 5%);
  border: 1px solid hsl(var(--maz-border));
  padding: 0.6rem;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  color: hsl(var(--maz-foreground));
}

.theme-toggle-btn:hover {
  background-color: hsl(var(--maz-foreground) / 10%);
  transform: rotate(15deg) scale(1.05);
}
</style>
