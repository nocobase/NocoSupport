import type { ConnectionsResource } from './en-US.js';

const idID: ConnectionsResource = {
  navigation: {
    integrations: 'Integrasi',
    connections: 'Koneksi',
    connectionsDescription:
      'Kredensial, status, dan proses setiap koneksi ke platform eksternal',
  },
  page: {
    title: 'Koneksi',
    description:
      'Setiap koneksi ke platform eksternal: apakah berfungsi, galat terakhir, dan apa yang dijalankan.',
    add: 'Tambah koneksi',
    loading: 'Memuat koneksi…',
    loadFailed: 'Koneksi tidak dapat dimuat.',
    empty: 'Belum ada koneksi.',
    platformMissing: 'Plugin platform belum terdaftar',
  },
  actions: {
    retry: 'Coba lagi',
    test: 'Uji',
    runs: 'Proses',
    edit: 'Ubah',
    delete: 'Hapus',
    cancel: 'Batal',
    save: 'Simpan',
    close: 'Tutup',
  },
  columns: {
    name: 'Nama',
    platform: 'Platform',
    state: 'Status',
    lastError: 'Galat terakhir',
    checkedAt: 'Diperiksa',
    actions: 'Tindakan',
  },
  state: {
    disabled: 'Nonaktif',
    ok: 'Berfungsi',
    error: 'Galat',
    off: 'Belum diperiksa',
    pausedUntil: 'Dijeda hingga {{time}}',
  },
  test: {
    succeeded: 'Koneksi berfungsi.',
    failed: 'Uji koneksi gagal.',
    skipped: 'Proses lain sedang berjalan; coba lagi sebentar lagi.',
  },
  form: {
    createTitle: 'Tambah koneksi',
    editTitle: 'Ubah koneksi',
    platform: 'Platform',
    choosePlatform: 'Pilih platform',
    platformRequired: 'Pilih sebuah platform.',
    name: 'Nama',
    nameRequired: 'Masukkan nama.',
    enabled: 'Aktif',
    noForm:
      'Plugin platform ini tidak menyediakan formulir pengaturan di sini, jadi hanya nama dan status aktif yang dapat diubah.',
    saved: 'Koneksi disimpan.',
    saveFailed: 'Koneksi tidak dapat disimpan.',
    forbidden: 'Anda tidak boleh mengubah koneksi.',
    invalidSettings: 'Beberapa pengaturan tidak valid.',
    secretsNotConfigured:
      'Kunci rahasia belum dikonfigurasi di server (SECRETS_KEYS), sehingga kredensial tidak dapat disimpan.',
    secretUnavailable:
      'Kredensial yang disimpan tidak dapat dibuka dengan kunci yang dikonfigurasi. Masukkan lagi.',
  },
  secret: {
    set: 'Sudah diisi',
    notSet: 'Belum diisi',
    cleared: 'Akan dihapus',
    keepPlaceholder: 'Tersimpan. Biarkan kosong untuk mempertahankannya.',
    clear: 'Hapus',
    undoClear: 'Pertahankan',
  },
  runs: {
    title: 'Proses {{name}}',
    description:
      'Uji, sinkronisasi, dan pengambilan terbaru, disimpan selama 30 hari.',
    loadFailed: 'Proses tidak dapat dimuat.',
    empty: 'Belum ada yang dijalankan.',
    kind: 'Jenis',
    state: 'Status',
    startedAt: 'Mulai',
    detail: 'Hasil',
    states: {
      running: 'Berjalan',
      succeeded: 'Berhasil',
      failed: 'Gagal',
      skipped: 'Dilewati',
    },
  },
  delete: {
    title: 'Hapus {{name}}?',
    description:
      'Koneksi, kredensial tersimpan, proses, dan kotak masuk webhook-nya akan dihapus. Tindakan ini tidak dapat dibatalkan.',
    done: 'Koneksi dihapus.',
    failed: 'Koneksi tidak dapat dihapus.',
  },
};

export default idID;
