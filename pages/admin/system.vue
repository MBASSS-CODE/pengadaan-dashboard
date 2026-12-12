<template>
  <div class="p-6 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div>
        <h1 class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))]">Sistem & Cache</h1>
        <p class="text-sm text-[color:hsl(var(--maz-muted))] mt-1">Status penyimpanan data, memori, dan penjadwalan</p>
      </div>
      
      <div class="flex gap-2">
        <MazBtn @click="fetchStats" :loading="loading" color="primary" outline size="sm">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh Data
        </MazBtn>
        <MazBtn @click="syncAllEndpoints" :loading="syncLoading" color="danger" size="sm">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          Sync Semua Sekarang
        </MazBtn>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <!-- RAM Usage Card -->
      <div class="bg-[color:hsl(var(--maz-background))] p-6 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm flex flex-col justify-between">
        <div class="flex items-center gap-4 mb-4">
          <div class="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg text-blue-600 dark:text-blue-400">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
            </svg>
          </div>
          <div>
            <h2 class="text-sm font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">RAM Digunakan</h2>
            <p class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))] mt-1" v-if="!loading">{{ formatBytes(stats.ramSizeBytes) }}</p>
            <div v-else class="h-8 w-24 bg-[color:hsl(var(--maz-foreground)_/_10%)] animate-pulse rounded mt-1"></div>
          </div>
        </div>
        <p class="text-xs text-[color:hsl(var(--maz-muted))]">Memori cache pada server node.js</p>
      </div>

      <!-- JSON Size Card -->
      <div class="bg-[color:hsl(var(--maz-background))] p-6 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm flex flex-col justify-between">
        <div class="flex items-center gap-4 mb-4">
          <div class="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg text-green-600 dark:text-green-400">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
            </svg>
          </div>
          <div>
            <h2 class="text-sm font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Ukuran Data (Disk)</h2>
            <p class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))] mt-1" v-if="!loading">{{ formatBytes(stats.totalSizeBytes) }}</p>
            <div v-else class="h-8 w-24 bg-[color:hsl(var(--maz-foreground)_/_10%)] animate-pulse rounded mt-1"></div>
          </div>
        </div>
        <p class="text-xs text-[color:hsl(var(--maz-muted))]">Total ukuran file JSON di disk</p>
      </div>

      <!-- JSON Files Card -->
      <div class="bg-[color:hsl(var(--maz-background))] p-6 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm flex flex-col justify-between">
        <div class="flex items-center gap-4 mb-4">
          <div class="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg text-purple-600 dark:text-purple-400">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <h2 class="text-sm font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Total File JSON</h2>
            <p class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))] mt-1" v-if="!loading">{{ stats.totalFiles }} File</p>
            <div v-else class="h-8 w-16 bg-[color:hsl(var(--maz-foreground)_/_10%)] animate-pulse rounded mt-1"></div>
          </div>
        </div>
        <p class="text-xs text-[color:hsl(var(--maz-muted))]">Jumlah berkas fisik cache tersimpan</p>
      </div>
    </div>

    <!-- Endpoint Aktif (Checklist) -->
    <div class="mb-8">
      <div class="bg-[color:hsl(var(--maz-background))] rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm overflow-hidden">
        <div class="p-6 border-b border-[color:hsl(var(--maz-border))] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 class="text-lg font-bold text-[color:hsl(var(--maz-foreground))] flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              Endpoint Aktif
            </h2>
            <p class="text-xs text-[color:hsl(var(--maz-muted))] mt-1">Centang endpoint yang ingin diambil datanya dari API Inaproc dan ditampilkan di dashboard</p>
          </div>
          <MazBtn @click="saveEndpointsConfig" :loading="savingEndpoints" color="primary" size="sm">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            Simpan Perubahan
          </MazBtn>
        </div>

        <div v-if="endpointConfigLoading" class="p-10 flex items-center justify-center">
          <MazSpinner color="primary" />
        </div>

        <div v-else class="p-6">
          <div v-for="(items, group) in endpointRegistry" :key="group" class="mb-6 last:mb-0">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-bold uppercase tracking-wider text-[color:hsl(var(--maz-primary))]">{{ group }}</h3>
              <button 
                @click="toggleAllGroup(group)" 
                class="text-xs font-medium text-[color:hsl(var(--maz-primary))] hover:underline cursor-pointer"
              >
                {{ isAllGroupActive(group) ? 'Nonaktifkan Semua' : 'Aktifkan Semua' }}
              </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              <label 
                v-for="item in items" 
                :key="item.endpoint"
                class="flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-200"
                :class="{
                  'border-[color:hsl(var(--maz-primary)_/_40%)] bg-[color:hsl(var(--maz-primary)_/_5%)]': isEndpointActive(group, item.endpoint),
                  'border-[color:hsl(var(--maz-border))] bg-[color:hsl(var(--maz-background))] hover:bg-[color:hsl(var(--maz-foreground)_/_3%)]': !isEndpointActive(group, item.endpoint)
                }"
              >
                <input 
                  type="checkbox" 
                  :checked="isEndpointActive(group, item.endpoint)"
                  @change="toggleEndpoint(group, item.endpoint)"
                  class="mt-0.5 w-4 h-4 accent-[hsl(var(--maz-primary))] rounded cursor-pointer"
                />
                <div class="flex-1 min-w-0">
                  <div class="text-sm font-semibold text-[color:hsl(var(--maz-foreground))]">{{ item.label }}</div>
                  <div class="text-[11px] text-[color:hsl(var(--maz-muted))] mt-0.5 leading-snug">{{ item.description }}</div>
                </div>
              </label>
            </div>
          </div>

          <div v-if="endpointSaveMessage" class="mt-4 p-3 rounded-lg text-sm bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-800">
            {{ endpointSaveMessage }}
          </div>
        </div>
      </div>
    </div>

    <!-- Main Content Area -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      <!-- Pengaturan Cron Job -->
      <div class="lg:col-span-1">
        <div class="bg-[color:hsl(var(--maz-background))] p-6 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm flex flex-col justify-between">
          <div>
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-lg font-bold text-[color:hsl(var(--maz-foreground))] flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Jadwal Sinkronisasi
              </h2>
              <div class="flex items-center gap-2">
                <MazSwitch v-model="isMainCronEnabled" @update:model-value="toggleMainCron" size="sm" color="success" />
                <span class="text-xs font-medium" :class="isMainCronEnabled ? 'text-green-600' : 'text-red-500'">
                  {{ isMainCronEnabled ? 'Aktif' : 'Mati' }}
                </span>
              </div>
            </div>

            <!-- Pilihan Frekuensi Ramah Pengguna -->
            <div class="mb-4">
              <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider mb-2">Frekuensi Sinkronisasi</label>
              <MazSelect 
                v-model="scheduleMode" 
                :options="frequencyOptions"
                size="sm"
                block
                :disabled="savingCron"
              />
            </div>

            <!-- Sub Opsi Berdasarkan Frekuensi -->
            <div v-if="scheduleMode === 'twice_daily'" class="mb-4">
              <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider mb-2">Pilihan Jam Eksekusi (WIB)</label>
              <MazSelect 
                v-model="selectedTwiceTime" 
                :options="twiceTimeOptions"
                size="sm"
                block
                :disabled="savingCron"
              />
            </div>

            <div v-else-if="scheduleMode === 'once_daily'" class="mb-4">
              <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider mb-2">Pilih Jam Eksekusi (WIB)</label>
              <MazSelect 
                v-model="selectedOnceTime" 
                :options="onceTimeOptions"
                size="sm"
                block
                :disabled="savingCron"
              />
            </div>

            <div v-else-if="scheduleMode === 'interval'" class="mb-4">
              <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider mb-2">Pilih Interval Waktu</label>
              <MazSelect 
                v-model="selectedInterval" 
                :options="intervalOptions"
                size="sm"
                block
                :disabled="savingCron"
              />
            </div>

            <div v-else-if="scheduleMode === 'custom'" class="mb-4">
              <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider mb-2">Ekspresi Cron Kustom</label>
              <MazInput 
                v-model="customCronExpression" 
                placeholder="0 6,12 * * *" 
                size="sm"
                :disabled="savingCron"
              />
              <p class="text-[11px] text-[color:hsl(var(--maz-muted))] mt-1">
                Format 5 kolom: <code class="bg-[color:hsl(var(--maz-foreground)_/_10%)] px-1 py-0.5 rounded">Menit Jam * * *</code>
              </p>
            </div>

            <!-- Kotak Penjelasan Waktu Eksekusi (Bahasa Manusia) -->
            <div class="mb-5 p-3 rounded-xl bg-[color:hsl(var(--maz-primary)_/_8%)] border border-[color:hsl(var(--maz-primary)_/_20%)] text-xs">
              <div class="font-semibold text-[color:hsl(var(--maz-primary))] flex items-center gap-1.5 mb-1">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Ringkasan Jadwal:
              </div>
              <p class="text-[color:hsl(var(--maz-foreground))] leading-relaxed mb-2 font-medium">
                {{ humanReadableSchedule }}
              </p>
              <div class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))] border-t border-[color:hsl(var(--maz-primary)_/_15%)] pt-1.5 mt-1.5">
                <span>Zona Waktu: <strong>WIB (Asia/Jakarta)</strong></span>
                <span class="font-mono bg-[color:hsl(var(--maz-foreground)_/_5%)] px-1.5 py-0.5 rounded">
                  {{ computedCronSchedule }}
                </span>
              </div>
            </div>

            <!-- Status Eksekusi Cron Real-time -->
            <div class="mb-5 p-3 rounded-xl bg-[color:hsl(var(--maz-foreground)_/_3%)] border border-[color:hsl(var(--maz-border))] text-xs space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-[color:hsl(var(--maz-foreground))]">Status Eksekusi</span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="{
                    'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300': maintenanceMode,
                    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 animate-pulse': !maintenanceMode && cronStatus.isRunning,
                    'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400': !maintenanceMode && !cronStatus.isRunning && isMainCronEnabled,
                    'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400': !maintenanceMode && !cronStatus.isRunning && !isMainCronEnabled
                  }"
                >
                  {{
                    maintenanceMode
                      ? 'Maintenance (Diblokir)'
                      : cronStatus.isRunning
                        ? 'Sedang Sinkronisasi...'
                        : isMainCronEnabled
                          ? 'Aktif (Siap)'
                          : 'Nonaktif'
                  }}
                </span>
              </div>
              <div class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))]">
                <span>Jadwal Berikutnya:</span>
                <span class="font-medium text-[color:hsl(var(--maz-foreground))]">{{ nextRunAt ? formatDate(nextRunAt) : '-' }}</span>
              </div>
              <div class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))]">
                <span>Terakhir Dijalankan:</span>
                <span class="font-medium text-[color:hsl(var(--maz-foreground))]">{{ formatDate(cronStatus.lastAttemptAt) }}</span>
              </div>
              <div v-if="cronStatus.lastTriggerSource" class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))]">
                <span>Sumber Trigger:</span>
                <span class="font-mono bg-[color:hsl(var(--maz-foreground)_/_6%)] px-1.5 py-0.5 rounded text-[color:hsl(var(--maz-foreground))]">
                  {{ cronStatus.lastTriggerSource }}
                </span>
              </div>
              <div v-if="cronStatus.lastSummary" class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))]">
                <span>Ringkasan Terakhir:</span>
                <span>
                  <strong class="text-green-600">{{ cronStatus.lastSummary.successCount }} sukses</strong>
                  <span v-if="cronStatus.lastSummary.errorCount > 0" class="text-red-500"> · {{ cronStatus.lastSummary.errorCount }} gagal</span>
                  <span class="text-[color:hsl(var(--maz-muted))]"> ({{ Math.round(cronStatus.lastSummary.durationMs / 1000) }}d)</span>
                </span>
              </div>
              <div v-if="cronStatus.lastError" class="mt-1.5 p-2 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-[11px] text-red-700 dark:text-red-300 break-words">
                <strong>Error terakhir:</strong> {{ cronStatus.lastError }}
              </div>
            </div>
          </div>
          
          <div>
            <MazBtn @click="saveCron" :loading="savingCron" color="primary" block>
              Simpan Jadwal
            </MazBtn>
            
            <div v-if="saveMessage" class="mt-4 p-3 rounded-lg text-sm bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border border-green-200 dark:border-green-800">
              {{ saveMessage }}
            </div>

            <!-- Panduan Hostinger Cloud Hosting Cron -->
            <div class="mt-5 pt-4 border-t border-[color:hsl(var(--maz-border))] text-xs">
              <div class="font-semibold text-[color:hsl(var(--maz-foreground))] mb-1.5 flex items-center gap-1.5">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2" />
                </svg>
                Cron Job Hostinger hPanel
              </div>
              <p class="text-[11px] text-[color:hsl(var(--maz-muted))] leading-relaxed mb-2">
                Pada Cloud Hosting Node.js App, worker dapat tidur saat idle. Di menu <strong>hPanel → Cron Jobs</strong> pilih tipe <strong>Node.js</strong>, isi perintah <code class="bg-[color:hsl(var(--maz-foreground)_/_8%)] px-1 py-0.5 rounded">scripts/cron.js</code>, dan pilih jadwal <strong>Setiap 15 menit (<code class="font-mono">*/15 * * * *</code>)</strong>.
              </p>
              <div v-if="webhookInfo.token" class="space-y-1.5">
                <div class="flex items-center justify-between text-[11px] text-[color:hsl(var(--maz-muted))]">
                  <span>Alternatif Webhook HTTP (Kustom):</span>
                  <button
                    v-if="webhookInfo.source !== 'env'"
                    @click="regenerateToken"
                    :disabled="regeneratingToken"
                    class="text-[color:hsl(var(--maz-primary))] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {{ regeneratingToken ? 'Mereset...' : 'Reset Token' }}
                  </button>
                </div>
                <div class="flex items-center gap-1.5">
                  <input
                    type="text"
                    readonly
                    :value="webhookTickUrl"
                    class="flex-1 min-w-0 text-[11px] font-mono px-2 py-1.5 rounded-lg border border-[color:hsl(var(--maz-border))] bg-[color:hsl(var(--maz-foreground)_/_4%)] text-[color:hsl(var(--maz-foreground))]"
                  />
                  <MazBtn @click="copyWebhookUrl" size="xs" color="secondary" outline>
                    {{ copiedWebhook ? 'Tersalin' : 'Salin' }}
                  </MazBtn>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Manajemen Data (Backup/Restore) -->
        <div class="bg-[color:hsl(var(--maz-background))] p-6 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm mt-6">
          <h2 class="text-lg font-bold text-[color:hsl(var(--maz-foreground))] mb-4 flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
            </svg>
            Backup & Restore Data
          </h2>

          <div class="mb-5 border-b border-[color:hsl(var(--maz-border))] pb-5">
            <p class="text-xs text-[color:hsl(var(--maz-muted))] mb-3">
              Unduh seluruh file data referensi ke dalam format ZIP untuk cadangan.
            </p>
            <MazBtn @click="downloadBackup" color="info" block outline>
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Unduh Backup (.zip)
            </MazBtn>
          </div>

          <div>
            <p class="text-xs text-[color:hsl(var(--maz-muted))] mb-3">
              Unggah file ZIP cadangan untuk memulihkan atau memasukkan data. <strong>Peringatan:</strong> Akan menimpa data yang ada jika nama file sama.
            </p>
            
            <input 
              type="file" 
              ref="fileInputRef" 
              accept=".zip" 
              class="hidden" 
              @change="handleFileUpload" 
            />
            
            <MazBtn @click="triggerFileInput" :loading="isUploading" color="warning" block outline>
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Upload Data (.zip)
            </MazBtn>
            
            <div v-if="uploadMessage" class="mt-3 p-2 rounded-lg text-[11px] font-medium" :class="uploadSuccess ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
              {{ uploadMessage }}
            </div>
          </div>
        </div>
      </div>

      <!-- Log Aktivitas -->
      <div class="lg:col-span-2">
        <div class="bg-[color:hsl(var(--maz-background))] rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm overflow-hidden h-full flex flex-col">
          <div class="p-6 border-b border-[color:hsl(var(--maz-border))] bg-[color:hsl(var(--maz-background))]">
            <h2 class="text-lg font-bold text-[color:hsl(var(--maz-foreground))] flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Riwayat Hit Endpoint (API)
            </h2>
          </div>
          
          <div class="overflow-auto flex-1 max-h-[400px]">
            <table class="w-full text-left text-sm text-[color:hsl(var(--maz-foreground))] relative">
              <thead class="text-xs uppercase bg-[color:hsl(var(--maz-foreground)_/_5%)] text-[color:hsl(var(--maz-muted))] sticky top-0 z-10 backdrop-blur-md">
                <tr>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))]">Grup</th>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))]">Endpoint</th>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))] text-center">Tahun</th>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))] text-center">Hasil Data</th>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))]">Terakhir Sinkronisasi</th>
                  <th scope="col" class="px-6 py-4 font-semibold border-b border-[color:hsl(var(--maz-border))]">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="logs.length === 0">
                  <td colspan="6" class="px-6 py-8 text-center text-[color:hsl(var(--maz-muted))]">Belum ada aktivitas sinkronisasi tercatat.</td>
                </tr>
                <tr 
                  v-for="(log, index) in logs" 
                  :key="`${log.group}-${log.endpoint}-${log.year}-${index}`"
                  class="border-b border-[color:hsl(var(--maz-border))] hover:bg-[color:hsl(var(--maz-foreground)_/_3%)] transition-colors"
                >
                  <td class="px-6 py-4 font-medium uppercase text-[color:hsl(var(--maz-primary))]">{{ log.group }}</td>
                  <td class="px-6 py-4 font-mono text-xs">{{ log.endpoint }}</td>
                  <td class="px-6 py-4 text-center font-mono text-xs">{{ log.year || '-' }}</td>
                  <td class="px-6 py-4 text-center font-bold">{{ log.count }}</td>
                  <td class="px-6 py-4 whitespace-nowrap">{{ formatDate(log.lastUpdated) }}</td>
                  <td class="px-6 py-4">
                    <span 
                      class="px-2.5 py-1 text-xs font-semibold rounded-full border border-transparent inline-block"
                      :class="{
                        'bg-[color:hsl(var(--maz-success)_/_15%)] text-[color:hsl(var(--maz-success)_/_100%)] dark:bg-[color:hsl(var(--maz-success)_/_20%)]': log.status && log.status.includes('Success'),
                        'bg-[color:hsl(var(--maz-destructive)_/_15%)] text-[color:hsl(var(--maz-destructive)_/_100%)] dark:bg-[color:hsl(var(--maz-destructive)_/_20%)]': !log.status || !log.status.includes('Success')
                      }"
                    >
                      {{ log.status }}
                    </span>
                    <div v-if="log.errorMessage" class="text-[11px] text-red-600 dark:text-red-400 mt-1 max-w-xs break-words">
                      {{ log.errorMessage }}
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
      
    </div>

    <!-- ─── Integrasi Data (Merge) ─────────────────────────────────────────── -->
    <div class="mt-8">
      <div class="bg-[color:hsl(var(--maz-background))] rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm overflow-hidden p-6 flex flex-col sm:flex-row justify-between items-center gap-4">
        <div>
          <h2 class="text-lg font-bold text-[color:hsl(var(--maz-foreground))] flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-2 text-[color:hsl(var(--maz-primary))]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Integrasi Data (Merge)
          </h2>
          <p class="text-xs text-[color:hsl(var(--maz-muted))] mt-1">Kelola dan jalankan proses penggabungan data secara terpusat (Realisasi Master, RUP, Transaksi, dan Rekap PPK)</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/admin/data-merge?tab=realisasi-master">
            <MazBtn color="secondary" size="sm">Merge Realisasi</MazBtn>
          </NuxtLink>
          <NuxtLink to="/admin/data-merge?tab=rekap-ppk">
            <MazBtn color="secondary" size="sm">Merge Rekap PPK</MazBtn>
          </NuxtLink>
          <NuxtLink to="/admin/data-merge">
            <MazBtn color="primary" size="sm">Kelola Merge Data</MazBtn>
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';

const loading = ref(true);
const syncLoading = ref(false);
const savingCron = ref(false);
const saveMessage = ref('');
const isMainCronEnabled = ref(true);

const cronSchedule = ref('0 6,12 * * *');
const logs = ref([]);
const cronStatus = ref({
  isRunning: false,
  startedAt: null,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastTriggerSource: null,
  lastSummary: null,
  lastError: null
});
const nextRunAt = ref(null);
const maintenanceMode = ref(false);
const webhookInfo = ref({ token: '', source: 'config' });
const regeneratingToken = ref(false);
const copiedWebhook = ref(false);
let statusPollTimer = null;
let wasRunning = false;

const webhookTickUrl = computed(() => {
  if (!webhookInfo.value.token) return '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/api/cron/tick?token=${webhookInfo.value.token}`;
});

// ─── Cron Schedule Presets & State ──────────────────────────────────────────
const scheduleMode = ref('twice_daily'); // 'twice_daily' | 'once_daily' | 'interval' | 'custom'
const selectedTwiceTime = ref('06_12'); // '06_12' | '06_18' | '08_16'
const selectedOnceTime = ref('06'); // '06' | '08' | '12' | '18' | '23'
const selectedInterval = ref('4'); // '2' | '4' | '6' | '12'
const customCronExpression = ref('0 6,12 * * *');

const frequencyOptions = [
  { label: '2 Kali Sehari (Rekomendasi)', value: 'twice_daily' },
  { label: '1 Kali Sehari', value: 'once_daily' },
  { label: 'Setiap Beberapa Jam (Interval)', value: 'interval' },
  { label: 'Kustom Manual (Mode Mahir)', value: 'custom' }
];

const twiceTimeOptions = [
  { label: 'Pukul 06:00 & 12:00 WIB (Pagi & Siang)', value: '06_12' },
  { label: 'Pukul 06:00 & 18:00 WIB (Pagi & Sore)', value: '06_18' },
  { label: 'Pukul 08:00 & 16:00 WIB (Jam Kerja)', value: '08_16' }
];

const onceTimeOptions = [
  { label: 'Pukul 06:00 WIB (Pagi Hari)', value: '06' },
  { label: 'Pukul 08:00 WIB (Awal Jam Kerja)', value: '08' },
  { label: 'Pukul 12:00 WIB (Siang Hari)', value: '12' },
  { label: 'Pukul 18:00 WIB (Sore / Pulang Kerja)', value: '18' },
  { label: 'Pukul 23:00 WIB (Malam Hari)', value: '23' }
];

const intervalOptions = [
  { label: 'Setiap 2 Jam Sekali', value: '2' },
  { label: 'Setiap 4 Jam Sekali', value: '4' },
  { label: 'Setiap 6 Jam Sekali', value: '6' },
  { label: 'Setiap 12 Jam Sekali', value: '12' }
];

const computedCronSchedule = computed(() => {
  if (scheduleMode.value === 'custom') {
    return customCronExpression.value ? customCronExpression.value.trim() : '0 6,12 * * *';
  }
  if (scheduleMode.value === 'twice_daily') {
    if (selectedTwiceTime.value === '06_18') return '0 6,18 * * *';
    if (selectedTwiceTime.value === '08_16') return '0 8,16 * * *';
    return '0 6,12 * * *';
  }
  if (scheduleMode.value === 'once_daily') {
    return `0 ${selectedOnceTime.value} * * *`;
  }
  if (scheduleMode.value === 'interval') {
    return `0 */${selectedInterval.value} * * *`;
  }
  return '0 6,12 * * *';
});

const humanReadableSchedule = computed(() => {
  if (!isMainCronEnabled.value) {
    return 'Sinkronisasi otomatis saat ini dalam keadaan NONAKTIF (Mati).';
  }
  const cron = computedCronSchedule.value;
  if (cron === '0 6,12 * * *') {
    return 'Setiap hari pada pukul 06:00 WIB dan 12:00 WIB.';
  }
  if (cron === '0 6,18 * * *') {
    return 'Setiap hari pada pukul 06:00 WIB dan 18:00 WIB.';
  }
  if (cron === '0 8,16 * * *') {
    return 'Setiap hari pada pukul 08:00 WIB dan 16:00 WIB (jam kerja).';
  }
  if (cron.startsWith('0 ') && cron.endsWith(' * * *')) {
    const parts = cron.split(' ');
    const hourPart = parts[1];
    if (hourPart && hourPart.startsWith('*/')) {
      const h = hourPart.replace('*/', '');
      return `Setiap ${h} jam sekali pada menit ke-00.`;
    }
    if (hourPart && !hourPart.includes(',')) {
      return `Setiap hari tepat pada pukul ${hourPart.padStart(2, '0')}:00 WIB.`;
    }
  }
  return `Berjalan berdasarkan format cron '${cron}' (Zona Waktu: Asia/Jakarta - WIB).`;
});

const parseScheduleToUi = (scheduleStr) => {
  if (!scheduleStr) {
    scheduleMode.value = 'twice_daily';
    selectedTwiceTime.value = '06_12';
    return;
  }
  const trimmed = scheduleStr.trim();
  if (trimmed === '0 6,12 * * *') {
    scheduleMode.value = 'twice_daily';
    selectedTwiceTime.value = '06_12';
  } else if (trimmed === '0 6,18 * * *') {
    scheduleMode.value = 'twice_daily';
    selectedTwiceTime.value = '06_18';
  } else if (trimmed === '0 8,16 * * *') {
    scheduleMode.value = 'twice_daily';
    selectedTwiceTime.value = '08_16';
  } else if (trimmed === '0 */2 * * *') {
    scheduleMode.value = 'interval';
    selectedInterval.value = '2';
  } else if (trimmed === '0 */4 * * *') {
    scheduleMode.value = 'interval';
    selectedInterval.value = '4';
  } else if (trimmed === '0 */6 * * *') {
    scheduleMode.value = 'interval';
    selectedInterval.value = '6';
  } else if (trimmed === '0 */12 * * *') {
    scheduleMode.value = 'interval';
    selectedInterval.value = '12';
  } else if (/^0 (\d{1,2}) \* \* \*$/.test(trimmed)) {
    const match = trimmed.match(/^0 (\d{1,2}) \* \* \*$/);
    scheduleMode.value = 'once_daily';
    selectedOnceTime.value = match[1];
  } else {
    scheduleMode.value = 'custom';
    customCronExpression.value = trimmed;
  }
};

const stats = ref({
  totalFiles: 0,
  totalSizeBytes: 0,
  ramSizeBytes: 0
});

// ─── Endpoint Config State ──────────────────────────────────────────────────
const endpointConfigLoading = ref(true);
const savingEndpoints = ref(false);
const endpointSaveMessage = ref('');
const endpointRegistry = ref({});
const localActiveEndpoints = ref({});

const fetchEndpointsConfig = async () => {
  endpointConfigLoading.value = true;
  try {
    const res = await $fetch('/api/admin/endpoints-config');
    if (res.success) {
      endpointRegistry.value = res.data.registry;
      // Deep clone to avoid mutation issues
      localActiveEndpoints.value = JSON.parse(JSON.stringify(res.data.activeEndpoints));
    }
  } catch (error) {
    console.error('Failed to load endpoints config', error);
  } finally {
    endpointConfigLoading.value = false;
  }
};

const isEndpointActive = (group, endpoint) => {
  return localActiveEndpoints.value[group]?.includes(endpoint) ?? false;
};

const toggleEndpoint = (group, endpoint) => {
  if (!localActiveEndpoints.value[group]) {
    localActiveEndpoints.value[group] = [];
  }
  const idx = localActiveEndpoints.value[group].indexOf(endpoint);
  if (idx === -1) {
    localActiveEndpoints.value[group].push(endpoint);
  } else {
    localActiveEndpoints.value[group].splice(idx, 1);
  }
};

const isAllGroupActive = (group) => {
  const registry = endpointRegistry.value[group];
  if (!registry) return false;
  return registry.every(item => isEndpointActive(group, item.endpoint));
};

const toggleAllGroup = (group) => {
  const registry = endpointRegistry.value[group];
  if (!registry) return;
  
  if (isAllGroupActive(group)) {
    // Nonaktifkan semua
    localActiveEndpoints.value[group] = [];
  } else {
    // Aktifkan semua
    localActiveEndpoints.value[group] = registry.map(item => item.endpoint);
  }
};

const saveEndpointsConfig = async () => {
  savingEndpoints.value = true;
  endpointSaveMessage.value = '';
  try {
    const res = await $fetch('/api/admin/endpoints-config', {
      method: 'POST',
      body: { activeEndpoints: localActiveEndpoints.value }
    });
    if (res.success) {
      endpointSaveMessage.value = res.message;
      setTimeout(() => { endpointSaveMessage.value = '' }, 3000);
    } else {
      alert('Gagal: ' + res.message);
    }
  } catch (error) {
    alert('Terjadi kesalahan saat menyimpan konfigurasi endpoint');
  } finally {
    savingEndpoints.value = false;
  }
};

// ─── Backup & Restore ───────────────────────────────────────────────────────
const fileInputRef = ref(null);
const isUploading = ref(false);
const uploadMessage = ref('');
const uploadSuccess = ref(false);

const downloadBackup = () => {
  // Buka rute download backup di tab baru
  window.open('/api/admin/data-backup', '_blank');
};

const triggerFileInput = () => {
  if (fileInputRef.value) {
    fileInputRef.value.click();
  }
};

const handleFileUpload = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  
  if (!file.name.endsWith('.zip')) {
    uploadSuccess.value = false;
    uploadMessage.value = 'Hanya menerima file berekstensi .zip';
    return;
  }

  isUploading.value = true;
  uploadMessage.value = '';
  
  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await $fetch('/api/admin/data-import', {
      method: 'POST',
      body: formData
    });
    
    uploadSuccess.value = res.success;
    uploadMessage.value = res.message;
    
    if (res.success) {
      // Refresh stats setelah import berhasil
      setTimeout(() => {
        fetchStats();
      }, 1000);
    }
  } catch (error) {
    uploadSuccess.value = false;
    uploadMessage.value = error.response?._data?.message || error.message || 'Gagal mengunggah file';
  } finally {
    isUploading.value = false;
    // Reset input file agar bisa mengunggah file yang sama lagi jika perlu
    if (fileInputRef.value) fileInputRef.value.value = '';
  }
};

// ─── Existing Functions ─────────────────────────────────────────────────────

const fetchStats = async () => {
  loading.value = true;
  try {
    const res = await $fetch('/api/admin/system-stats');
    if (res.success) {
      stats.value = res.data;
    }
    await fetchCronInfo();
  } catch (error) {
    console.error('Failed to load system stats', error);
  } finally {
    loading.value = false;
  }
};

const startStatusPolling = () => {
  if (statusPollTimer) return;
  statusPollTimer = setInterval(() => {
    fetchCronInfo();
  }, 5000);
};

const stopStatusPolling = () => {
  if (statusPollTimer) {
    clearInterval(statusPollTimer);
    statusPollTimer = null;
  }
};

const fetchCronInfo = async () => {
  try {
    const res = await $fetch('/api/admin/cron');
    if (res.success) {
      if (res.data.config?.schedule) {
        cronSchedule.value = res.data.config.schedule;
        parseScheduleToUi(res.data.config.schedule);
      }
      isMainCronEnabled.value = res.data.config?.enableMainCron !== false;
      if (res.data.status) {
        cronStatus.value = res.data.status;
        if (res.data.status.isRunning) {
          wasRunning = true;
          startStatusPolling();
        } else {
          stopStatusPolling();
          if (wasRunning) {
            wasRunning = false;
            fetchStats();
          }
        }
      }
      nextRunAt.value = res.data.nextRunAt || null;
      maintenanceMode.value = Boolean(res.data.maintenanceMode);
      if (res.data.webhook) {
        webhookInfo.value = res.data.webhook;
      }
      if (res.data.logs) {
        // Urutkan dari yang terbaru
        logs.value = res.data.logs.sort((a, b) => new Date(b.lastUpdated) - new Date(a.lastUpdated));
      }
    }
  } catch (error) {
    console.error('Failed to load cron config', error);
  }
};

const copyWebhookUrl = async () => {
  if (!webhookTickUrl.value) return;
  try {
    await navigator.clipboard.writeText(webhookTickUrl.value);
    copiedWebhook.value = true;
    setTimeout(() => { copiedWebhook.value = false; }, 2000);
  } catch {
    alert('Gagal menyalin URL ke clipboard');
  }
};

const regenerateToken = async () => {
  if (!confirm('Reset token webhook cron? URL lama tidak akan berlaku lagi.')) return;
  regeneratingToken.value = true;
  try {
    const res = await $fetch('/api/admin/cron-token', { method: 'POST' });
    if (res.success && res.data) {
      webhookInfo.value = res.data;
      alert(res.message);
    } else {
      alert('Gagal: ' + res.message);
    }
  } catch {
    alert('Terjadi kesalahan saat mereset token cron');
  } finally {
    regeneratingToken.value = false;
  }
};

const toggleMainCron = async () => {
  savingCron.value = true;
  saveMessage.value = '';
  try {
    const res = await $fetch('/api/admin/cron', {
      method: 'POST',
      body: { enableMainCron: isMainCronEnabled.value }
    });
    if (res.success) {
      saveMessage.value = 'Status cron berhasil diubah';
      await fetchCronInfo();
      setTimeout(() => { saveMessage.value = '' }, 3000);
    } else {
      alert('Gagal: ' + res.message);
      // Revert if failed
      isMainCronEnabled.value = !isMainCronEnabled.value;
    }
  } catch (error) {
    alert('Terjadi kesalahan saat menyimpan jadwal');
    isMainCronEnabled.value = !isMainCronEnabled.value;
  } finally {
    savingCron.value = false;
  }
};

const saveCron = async () => {
  savingCron.value = true;
  saveMessage.value = '';
  try {
    const finalSchedule = computedCronSchedule.value;
    const res = await $fetch('/api/admin/cron', {
      method: 'POST',
      body: { schedule: finalSchedule }
    });
    if (res.success) {
      cronSchedule.value = finalSchedule;
      saveMessage.value = res.message;
      await fetchCronInfo();
      setTimeout(() => { saveMessage.value = '' }, 3000);
    } else {
      alert('Gagal: ' + res.message);
    }
  } catch (error) {
    alert(error.response?._data?.message || error.message || 'Terjadi kesalahan saat menyimpan jadwal');
  } finally {
    savingCron.value = false;
  }
};

const syncAllEndpoints = async () => {
  if (!confirm('Apakah Anda yakin ingin menyinkronkan ulang seluruh data sekarang? Proses ini akan berjalan di latar belakang dan mungkin membutuhkan waktu beberapa saat.')) {
    return;
  }
  
  syncLoading.value = true;
  try {
    const res = await $fetch('/api/admin/cron-sync', { method: 'POST' });
    if (res.success) {
      alert('Berhasil: ' + res.message);
      // Wait a bit and refresh logs + start polling
      setTimeout(fetchCronInfo, 1000);
    } else {
      alert('Gagal: ' + res.message);
    }
  } catch (error) {
    alert('Terjadi kesalahan saat memicu sinkronisasi');
  } finally {
    syncLoading.value = false;
  }
};

const formatDate = (dateString) => {
  if (!dateString) return '-';
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(date);
};

const formatBytes = (bytes, decimals = 2) => {
  if (!+bytes) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};

onMounted(() => {
  fetchStats();
  fetchEndpointsConfig();
});

onUnmounted(() => {
  stopStatusPolling();
});

</script>
