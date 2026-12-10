<template>
  <div class="p-6 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div>
        <h1 class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))]">Data PPK (Pejabat Pembuat Komitmen)</h1>
        <p class="text-sm text-[color:hsl(var(--maz-muted))] mt-1">
          Lengkapi data master PPK per tahun anggaran. Varian nama tersamarkan (*masked*) dan nama asli dari RUP/Tender otomatis digabung menjadi satu entri kanonik.
        </p>
      </div>
      <div class="flex items-center gap-2.5 flex-wrap">
        <div class="flex items-center gap-2 bg-[color:hsl(var(--maz-background))] px-3 py-1.5 rounded-lg border border-[color:hsl(var(--maz-border))]">
          <label for="ppk-year-select" class="text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Tahun:</label>
          <select
            id="ppk-year-select"
            v-model="selectedYear"
            @change="fetchPpk"
            class="bg-transparent text-sm font-semibold text-[color:hsl(var(--maz-foreground))] focus:outline-none cursor-pointer"
          >
            <option v-for="yr in yearOptions" :key="yr" :value="yr">{{ yr }}</option>
          </select>
        </div>
        <MazBtn @click="fetchPpk" :loading="loading" color="primary" outline size="sm">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </MazBtn>
      </div>
    </div>

    <!-- Stats -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div
        @click="activeTab = 'active'"
        class="bg-[color:hsl(var(--maz-background))] p-4 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm cursor-pointer hover:border-[color:hsl(var(--maz-primary)_/_50%)] transition-colors"
      >
        <div class="text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">PPK Aktif ({{ selectedYear }})</div>
        <div class="text-2xl font-bold text-[color:hsl(var(--maz-foreground))] mt-1">{{ meta.totalFromApi }}</div>
      </div>
      <div class="bg-[color:hsl(var(--maz-background))] p-4 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm">
        <div class="text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Sudah Dilengkapi</div>
        <div class="text-2xl font-bold text-green-600 mt-1">{{ meta.totalCompleted }}</div>
      </div>
      <div class="bg-[color:hsl(var(--maz-background))] p-4 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm">
        <div class="text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Belum Dilengkapi</div>
        <div class="text-2xl font-bold text-amber-500 mt-1">{{ meta.totalIncomplete }}</div>
      </div>
      <div
        @click="activeTab = 'archived'"
        class="bg-[color:hsl(var(--maz-background))] p-4 rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm cursor-pointer hover:border-[color:hsl(var(--maz-primary)_/_50%)] transition-colors"
      >
        <div class="text-xs font-semibold text-[color:hsl(var(--maz-muted))] uppercase tracking-wider">Arsip / Tahun Lain</div>
        <div class="text-2xl font-bold text-slate-500 mt-1">{{ meta.totalArchived }}</div>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex items-center gap-2 mb-4 border-b border-[color:hsl(var(--maz-border))]">
      <button
        type="button"
        @click="activeTab = 'active'"
        class="px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px"
        :class="activeTab === 'active'
          ? 'border-[color:hsl(var(--maz-primary))] text-[color:hsl(var(--maz-primary))]'
          : 'border-transparent text-[color:hsl(var(--maz-muted))] hover:text-[color:hsl(var(--maz-foreground))]'"
      >
        PPK Aktif {{ selectedYear }} ({{ ppkList.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'archived'"
        class="px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors -mb-px"
        :class="activeTab === 'archived'
          ? 'border-[color:hsl(var(--maz-primary))] text-[color:hsl(var(--maz-primary))]'
          : 'border-transparent text-[color:hsl(var(--maz-muted))] hover:text-[color:hsl(var(--maz-foreground))]'"
      >
        Arsip &amp; Histori Tahun Lain ({{ archivedList.length }})
      </button>
    </div>

    <!-- PPK List -->
    <div class="bg-[color:hsl(var(--maz-background))] rounded-xl border border-[color:hsl(var(--maz-border))] shadow-sm overflow-hidden">
      <div v-if="loading" class="p-10 flex items-center justify-center">
        <MazSpinner color="primary" />
      </div>

      <div v-else class="divide-y divide-[color:hsl(var(--maz-border))]">
        <div 
          v-for="(ppk, idx) in displayedList" 
          :key="ppk.id ? `db-${ppk.id}` : ppk.nip_nama_masked" 
          class="p-5 transition-colors"
          :class="{ 'bg-[color:hsl(var(--maz-foreground)_/_2%)]': idx % 2 === 0 }"
        >
          <div class="flex flex-col lg:flex-row lg:items-start gap-4">
            <!-- Left: Status & Canonical Info -->
            <div class="flex items-start gap-3 lg:w-2/5 min-w-0">
              <div class="mt-1 shrink-0">
                <span 
                  v-if="ppk.is_completed"
                  class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                <span 
                  v-else
                  class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </span>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-sm font-bold text-[color:hsl(var(--maz-foreground))]">
                    {{ ppk.nama_lengkap || ppk.display_name || ppk.nip_nama_masked }}
                  </span>
                  <span v-if="ppk.is_in_db" class="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800 whitespace-nowrap">
                    Tersimpan di DB
                  </span>
                  <span v-else class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                    Data Ekstrak (Belum Disimpan)
                  </span>
                  <span
                    v-if="ppk._archive_reason === 'archived'"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700 whitespace-nowrap"
                  >
                    Diarsipkan
                  </span>
                  <span
                    v-else-if="ppk._archive_reason === 'other_year'"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border border-purple-200 dark:border-purple-800 whitespace-nowrap"
                  >
                    Tidak Muncul di {{ selectedYear }}
                  </span>
                  <span
                    v-if="ppk.linked_accounts && ppk.linked_accounts.length > 0"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap"
                  >
                    Akun Login: {{ ppk.linked_accounts.map(a => a.username).join(', ') }}
                  </span>
                  <span
                    v-if="ppk.nip_warning"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-300 dark:border-amber-700 whitespace-nowrap"
                    :title="ppk.nip_warning"
                  >
                    {{ ppk.nip_warning }}
                  </span>
                </div>

                <div class="text-xs font-mono text-[color:hsl(var(--maz-muted))] break-all mt-1">
                  {{ ppk.display_key || ppk.nip_nama_masked }}
                </div>

                <div v-if="ppk.nip_asli" class="text-xs text-[color:hsl(var(--maz-muted))] mt-0.5">
                  NIP: <span class="font-mono">{{ ppk.nip_asli }}</span>
                </div>

                <div v-if="(ppk.sources && ppk.sources.length) || (ppk.aliases && ppk.aliases.length > 1)" class="mt-1.5 flex items-center gap-1.5 flex-wrap">
                  <span
                    v-if="ppk.packet_count > 0"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-[color:hsl(var(--maz-foreground)_/_6%)] text-[color:hsl(var(--maz-muted))]"
                  >
                    {{ ppk.packet_count }} entri ({{ ppk.sources.join(', ') }})
                  </span>
                  <span
                    v-if="ppk.aliases && ppk.aliases.length > 1"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-900/20 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-help"
                    :title="`Varian tergabung:\n${ppk.aliases.join('\n')}`"
                  >
                    {{ ppk.aliases.length }} varian nama tergabung
                  </span>
                </div>

                <div v-if="ppk.updated_at" class="text-[10px] text-[color:hsl(var(--maz-muted))] mt-1">
                  Terakhir diperbarui: {{ formatDate(ppk.updated_at) }}
                </div>
              </div>
            </div>

            <!-- Right: Edit Form / Actions -->
            <div class="flex-1">
              <div v-if="isEditing(ppk)" class="space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">
                      Nama Lengkap <span class="text-red-500">*</span>
                    </label>
                    <MazInput v-model="editForm.nama_lengkap" placeholder="Nama lengkap PPK" size="sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">NIP Asli</label>
                    <MazInput v-model="editForm.nip_asli" placeholder="NIP 18 digit (opsional)" size="sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">Jabatan</label>
                    <MazInput v-model="editForm.jabatan" placeholder="Jabatan (opsional)" size="sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">Unit Kerja</label>
                    <MazInput v-model="editForm.unit_kerja" placeholder="Unit kerja (opsional)" size="sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">Telepon</label>
                    <MazInput v-model="editForm.telepon" placeholder="No. telepon (opsional)" size="sm" />
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-[color:hsl(var(--maz-muted))] mb-1 uppercase tracking-wider">Email</label>
                    <MazInput v-model="editForm.email" placeholder="Email (opsional)" size="sm" />
                  </div>
                </div>
                <div class="flex gap-2 pt-1">
                  <MazBtn @click="savePpk" :loading="saving" color="primary" size="sm">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    Simpan
                  </MazBtn>
                  <MazBtn @click="cancelEdit" color="transparent" size="sm">Batal</MazBtn>
                </div>
              </div>

              <div v-else class="flex items-center flex-wrap gap-2">
                <MazBtn @click="startEdit(ppk)" color="primary" outline size="sm">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                  {{ ppk.is_completed ? 'Edit' : 'Lengkapi Data' }}
                </MazBtn>

                <MazBtn
                  v-if="ppk.is_active"
                  @click="toggleActive(ppk, false)"
                  color="warning"
                  outline
                  size="sm"
                  title="Sembunyikan PPK ini dari daftar aktif dan pindahkan ke Arsip"
                >
                  Arsipkan
                </MazBtn>

                <MazBtn
                  v-else
                  @click="toggleActive(ppk, true)"
                  color="success"
                  outline
                  size="sm"
                  title="Kembalikan PPK ini ke daftar aktif"
                >
                  Aktifkan Kembali
                </MazBtn>

                <MazBtn
                  v-if="ppk.is_in_db"
                  @click="deletePpk(ppk)"
                  color="danger"
                  outline
                  size="sm"
                  :disabled="ppk.linked_accounts && ppk.linked_accounts.length > 0"
                  :title="ppk.linked_accounts && ppk.linked_accounts.length > 0 ? 'Tidak dapat dihapus karena tertaut ke akun login PPK' : 'Hapus dari database master PPK'"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </MazBtn>

                <!-- Quick info if completed -->
                <div v-if="ppk.is_completed" class="hidden sm:flex items-center gap-4 text-xs text-[color:hsl(var(--maz-muted))] ml-2">
                  <span v-if="ppk.jabatan">{{ ppk.jabatan }}</span>
                  <span v-if="ppk.unit_kerja">{{ ppk.unit_kerja }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="displayedList.length === 0" class="p-10 text-center text-[color:hsl(var(--maz-muted))]">
          <p class="font-medium">
            {{ activeTab === 'active' ? `Belum ada data PPK untuk tahun ${selectedYear}.` : 'Tidak ada PPK pada arsip atau tahun lain.' }}
          </p>
          <p v-if="activeTab === 'active'" class="text-sm mt-1">
            Pastikan data RUP / Non-Tender tahun {{ selectedYear }} sudah di-sync terlebih dahulu.
          </p>
        </div>
      </div>
    </div>

    <!-- Save notification -->
    <div v-if="notification" class="fixed bottom-6 right-6 z-50 max-w-sm">
      <div 
        class="px-4 py-3 rounded-lg shadow-lg text-sm font-medium border"
        :class="{
          'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800': notificationType === 'success',
          'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800': notificationType === 'error'
        }"
      >
        {{ notification }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';

const currentYear = new Date().getFullYear();
const selectedYear = ref(String(currentYear));
const yearOptions = computed(() => {
  const ys = [];
  for (let y = currentYear + 1; y >= 2024; y--) {
    ys.push(String(y));
  }
  return ys;
});

const loading = ref(true);
const saving = ref(false);
const activeTab = ref('active');
const ppkList = ref([]);
const archivedList = ref([]);
const meta = ref({ totalFromApi: 0, totalCompleted: 0, totalIncomplete: 0, totalArchived: 0 });

const displayedList = computed(() => (activeTab.value === 'active' ? ppkList.value : archivedList.value));

// Edit state
const editingId = ref(null);
const editingMasked = ref(null);
const editForm = ref({
  nama_lengkap: '',
  nip_asli: '',
  jabatan: '',
  unit_kerja: '',
  telepon: '',
  email: ''
});

const isEditing = (ppk) => {
  if (editingId.value && ppk.id) {
    return Number(editingId.value) === Number(ppk.id);
  }
  return Boolean(editingMasked.value && editingMasked.value === ppk.nip_nama_masked);
};

// Notification
const notification = ref('');
const notificationType = ref('success');
let notificationTimer = null;

const showNotification = (msg, type = 'success') => {
  notification.value = msg;
  notificationType.value = type;
  if (notificationTimer) clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => { notification.value = ''; }, 3500);
};

const formatDate = (dateString) => {
  if (!dateString) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  }).format(new Date(dateString));
};

const fetchPpk = async () => {
  loading.value = true;
  try {
    const res = await $fetch('/api/admin/ppk-master', { params: { tahun: selectedYear.value } });
    if (res.success) {
      ppkList.value = res.data || [];
      archivedList.value = res.archived || [];
      meta.value = res.meta || { totalFromApi: 0, totalCompleted: 0, totalIncomplete: 0, totalArchived: 0 };
      if (res.warning) {
        showNotification(res.warning, 'error');
      }
    }
  } catch (error) {
    console.error('Failed to load PPK', error);
    showNotification('Gagal memuat data PPK', 'error');
  } finally {
    loading.value = false;
  }
};

const startEdit = (ppk) => {
  editingId.value = ppk.id || null;
  editingMasked.value = ppk.nip_nama_masked;
  editForm.value = {
    nama_lengkap: ppk.nama_lengkap || (!ppk.is_in_db && ppk.display_name && !String(ppk.display_name).includes('*') ? ppk.display_name : ''),
    nip_asli: ppk.nip_asli || '',
    jabatan: ppk.jabatan || '',
    unit_kerja: ppk.unit_kerja || '',
    telepon: ppk.telepon || '',
    email: ppk.email || ''
  };
};

const cancelEdit = () => {
  editingId.value = null;
  editingMasked.value = null;
  editForm.value = { nama_lengkap: '', nip_asli: '', jabatan: '', unit_kerja: '', telepon: '', email: '' };
};

const savePpk = async () => {
  if (!editForm.value.nama_lengkap.trim()) {
    showNotification('Nama lengkap wajib diisi', 'error');
    return;
  }

  saving.value = true;
  try {
    const res = await $fetch('/api/admin/ppk-master', {
      method: 'POST',
      body: {
        id: editingId.value,
        nip_nama_masked: editingMasked.value,
        tahun: selectedYear.value,
        ...editForm.value
      }
    });
    if (res.success) {
      showNotification(res.message);
      cancelEdit();
      await fetchPpk();
    }
  } catch (error) {
    showNotification(error?.data?.statusMessage || 'Gagal menyimpan data PPK', 'error');
  } finally {
    saving.value = false;
  }
};

const toggleActive = async (ppk, nextActive) => {
  if (!nextActive) {
    const hasAccount = ppk.linked_accounts && ppk.linked_accounts.length > 0;
    const msg = hasAccount
      ? `PPK ini tertaut ke akun login (${ppk.linked_accounts.map(a => a.username).join(', ')}). Pindahkan ke tab Arsip / Nonaktif?`
      : `Arsipkan "${ppk.display_name || ppk.nip_nama_masked}" agar tidak tampil di daftar PPK aktif?`;
    if (!confirm(msg)) return;
  }

  try {
    const res = await $fetch('/api/admin/ppk-master', {
      method: 'POST',
      body: {
        action: 'set_active',
        id: ppk.id,
        nip_nama_masked: ppk.nip_nama_masked,
        is_active: nextActive
      }
    });
    if (res.success) {
      showNotification(res.message);
      await fetchPpk();
    }
  } catch (error) {
    showNotification(error?.data?.statusMessage || 'Gagal mengubah status PPK', 'error');
  }
};

const deletePpk = async (ppk) => {
  if (!confirm(`Yakin ingin menghapus data PPK "${ppk.display_name || ppk.nip_nama_masked}" dari database?`)) return;

  try {
    const res = await $fetch('/api/admin/ppk-master', {
      method: 'DELETE',
      body: {
        id: ppk.id,
        nip_nama_masked: ppk.nip_nama_masked,
        tahun: selectedYear.value
      }
    });
    if (res.success) {
      showNotification(res.message);
      await fetchPpk();
    }
  } catch (error) {
    showNotification(error?.data?.statusMessage || 'Gagal menghapus data PPK', 'error');
  }
};

onMounted(() => {
  fetchPpk();
});
</script>
