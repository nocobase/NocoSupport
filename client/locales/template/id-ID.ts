import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in id-ID. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Penjelajah basis data',
    description:
      'Telusuri koneksi basis data, struktur tabel, indeks, dan batasan (read-only).',
    connection: 'Koneksi',
    chooseConnection: 'Pilih koneksi',
    defaultConnection: 'Default',
    schemaManagement: {
      managed: 'Dikelola oleh aplikasi',
      external: 'Dikelola secara eksternal',
    },
    tables: 'Tabel',
    tablesIn: 'Tabel di {{connection}}',
    searchTables: 'Cari berdasarkan nama atau judul tabel',
    clearSearch: 'Hapus pencarian',
    tableCount_one: '{{count}} tabel',
    tableCount_other: '{{count}} tabel',
    tablesMatched_one: '{{count}} tabel cocok dari {{total}}',
    tablesMatched_other: '{{count}} tabel cocok dari {{total}}',
    loadingTables_one: 'Memuat tabel… {{count}} sudah dibaca',
    loadingTables_other: 'Memuat tabel… {{count}} sudah dibaca',
    truncated_one:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel tersebut.',
    truncated_other:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel-tabel ini.',
    partial_one:
      'Pemuatan berhenti setelah {{count}} tabel; pencarian hanya mencakup tabel tersebut.',
    partial_other:
      'Pemuatan berhenti setelah {{count}} tabel; pencarian hanya mencakup tabel-tabel ini.',
    selectedHidden:
      'Tabel yang terbuka “{{table}}” tidak cocok dengan pencarian.',
    kind: {
      table: 'Tabel',
      view: 'View',
      materializedView: 'View terwujud',
    },
    kindLabel: 'Jenis',
    collectionName: 'Nama',
    tableName: 'Tabel',
    schema: 'Skema',
    fields: 'Field',
    fieldsOf: 'Field dari {{table}}',
    searchFields: 'Cari berdasarkan nama, judul, deskripsi, atau tipe field',
    fieldCount_one: '{{count}} field',
    fieldCount_other: '{{count}} field',
    fieldsMatched_one: '{{count}} field cocok dari {{total}}',
    fieldsMatched_other: '{{count}} field cocok dari {{total}}',
    column: {
      field: 'Field',
      type: 'Tipe dan atribut',
      nullable: 'Boleh kosong',
      references: 'Merujuk ke',
    },
    primaryKey: 'Kunci utama',
    yes: 'Ya',
    no: 'Tidak',
    notReported: 'Tidak dilaporkan',
    notApplicable: 'Tidak berlaku',
    relationNullable: 'Relasi, bukan kolom',
    nullableTag: {
      yes: 'Boleh kosong',
      no: 'Tidak boleh kosong',
      unknown: 'Status kosong tidak dilaporkan',
    },
    none: 'Tidak ada',
    warnings_one: '{{count}} catatan pemeriksaan',
    warnings_other: '{{count}} catatan pemeriksaan',
    warningDescription: 'Beberapa detail mungkin tidak lengkap.',
    backToTables: 'Semua tabel',
    selectTable: 'Pilih tabel untuk melihat field-nya.',
    loading: 'Memuat',
    signIn: 'Masuk',
    retry: 'Coba lagi',
    notice: {
      unauthenticated: 'Sesi telah berakhir',
      forbidden: 'Anda tidak memiliki izin untuk menelusuri basis data',
      connectionNotFound: 'Koneksi ini tidak ada',
      tableNotFound: 'Tabel ini tidak ada di koneksi tersebut',
      unavailable: 'Basis data sedang tidak tersedia',
      failed: 'Tidak dapat memuat informasi basis data',
      noConnections: 'Belum ada koneksi basis data yang dikonfigurasi',
      noTables: 'Koneksi ini tidak memiliki tabel',
      noFields: 'Tabel ini tidak memiliki field',
      unresolvable:
        'Definisi tabel yang tersimpan tidak cocok dengan basis data sehingga tidak dapat ditampilkan. Minta administrator untuk menyelaraskannya.',
      nameConflict:
        'Nama sebuah tabel tidak sesuai aturan penamaan koneksi, atau dua tabel mendapat nama yang sama menurut aturan tersebut, sehingga tabel tidak dapat didaftarkan. Ganti nama tabel atau ubah pengaturan penamaan koneksi.',
      tableNameConflict:
        'Nama tabel ini tidak sesuai aturan penamaan koneksi atau sama dengan tabel lain, sehingga detailnya tidak dapat ditampilkan. Ganti nama tabel atau ubah pengaturan penamaan koneksi.',
      readDenied: 'Akun basis data tidak diizinkan membaca skema ini',
      invalidRequest: 'Basis data menolak permintaan ini',
      timeout: 'Basis data tidak merespons tepat waktu',
    },
    hint: {
      noConnections:
        'Tambahkan koneksi di database.connections pada config.yml, lalu mulai ulang aplikasi.',
      noTables: 'Tabel akan muncul di sini setelah dibuat di basis data ini.',
      noFields: 'Field akan muncul di sini setelah ditambahkan ke tabel ini.',
    },
    refresh: 'Muat ulang',
    tableComment: 'Komentar:',
    structureView: 'Tampilan struktur',
    view: { logical: 'Definisi logis', physical: 'Struktur fisik' },
    attribute: {
      default: 'Default {{value}}',
      autoIncrement: 'Auto-increment',
      unique: 'Unik',
      length: 'Panjang {{value}}',
      precision: 'Presisi {{value}}',
      values_one: '{{count}} opsi',
      values_other: '{{count}} opsi',
    },
    relation: {
      belongsTo: 'Many to one',
      hasOne: 'One to one',
      hasMany: 'One to many',
      belongsToMany: 'Many to many',
    },
    indexes: 'Indeks',
    constraints: 'Batasan',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} item',
    index: { partial: 'Parsial', valid: 'Valid', invalid: 'Tidak valid' },
    sql: {
      viewDefinition: 'Definisi view (SQL read-only)',
      copy: 'Salin SQL',
      copied: 'SQL disalin',
      copyFailed: 'Tidak dapat menyalin SQL',
      expand: 'Tampilkan semua',
      collapse: 'Tampilkan lebih sedikit',
    },
    physical: {
      loading: 'Membaca struktur fisik',
      columns: 'Kolom',
      foreignKeys: 'Foreign key',
      indexes: 'Indeks',
      constraints: 'Batasan unik dan check',
      noDefault: 'Tanpa default',
    },
    warning: {
      partial: 'Hanya sebagian {{aspect}} yang dapat dibaca.',
      incomplete: 'Hanya sebagian {{aspect}} yang dapat dibaca.',
      unsupported: 'Basis data ini tidak melaporkan {{aspect}}.',
      jsonDefault:
        'Default field JSON bukan JSON yang valid; ditampilkan apa adanya dari basis data.',
    },
    aspect: {
      columns: 'kolom',
      primaryKey: 'primary key',
      uniqueConstraints: 'batasan unik',
      indexes: 'indeks',
      foreignKeys: 'foreign key',
      checkConstraints: 'batasan check',
      comments: 'komentar',
      viewDefinition: 'definisi view',
      unknown: 'struktur',
    },
  },
  pendingFeedback: {
    working: 'Memproses…',
    longWait:
      'Ini memakan waktu lebih lama dari biasanya. Anda dapat terus menunggu.',
  },
  taskProgress: {
    queued: 'Menunggu dimulai',
    running: 'Sedang berjalan',
    completed: 'Selesai',
    failed: 'Gagal',
    canceled: 'Dibatalkan',
    count: '{{processed}} dari {{total}}',
    processed: '{{processed}} diproses',
    background: 'Tetap berjalan meskipun Anda meninggalkan halaman ini.',
  },
  listFeedback: {
    loading: 'Memuat',
    forbidden: 'Akses ditolak',
    unauthenticated: 'Sesi telah berakhir',
    refreshFailed: 'Gagal memuat ulang; menampilkan data sebelumnya',
    retry: 'Coba lagi',
    retrying: 'Mencoba lagi…',
    clear: 'Hapus filter',
    signIn: 'Masuk',
  },
  flowDiagram: {
    controls: 'Kontrol diagram',
    fitView: 'Sesuaikan tampilan',
    fullscreen: 'Layar penuh',
    exitFullscreen: 'Keluar dari layar penuh',
    escapeHint: 'Tekan Esc untuk keluar',
    leavesTo: 'Menuju ke',
    arrivesFrom: 'Datang dari',
    otherRoutes: 'Jalur lain',
    minimap: 'Ikhtisar diagram',
    configure: 'Konfigurasi',
    overview: 'Ikhtisar diagram',
    actualSize: 'Ukuran asli',
    states: 'Status',
    transitions: 'Transisi',
    configurable: 'Parameter',
    current: 'Saat ini',
    visited: 'Sudah dilalui',
    initial: 'Awal',
    final: 'Akhir',
    state: 'Status',
    zoomOut: 'Perkecil',
    zoomIn: 'Perbesar',
    fit: 'Sesuaikan tampilan',
    empty: 'Tidak ada status untuk ditampilkan.',
    loading: 'Menyusun diagram…',
    failed: 'Tidak dapat menyusun diagram ini.',
    nodeHelp: 'Tekan Enter atau Spasi untuk memilih status.',
    edgeHelp: 'Tekan Enter atau Spasi untuk memilih transisi.',
  },
  settings: {
    listChanged: 'Daftar telah berubah. Coba lagi.',
    setup: {
      title: 'Prasyarat fitur',
      checking: 'Memeriksa konfigurasi saat ini…',
      checkAgain: 'Periksa lagi',
      ready: 'Prasyarat yang diperiksa sudah siap.',
      missing: 'Tinjau item konfigurasi di bawah ini.',
      manageMembers: 'Kelola anggota',
      manageMembersFor: 'Kelola anggota {{role}}',
      unavailable: 'Tidak dapat memeriksa saat ini. Coba lagi.',
      signIn:
        'Sesi Anda telah berakhir. Masuk lagi untuk memeriksa konfigurasi.',
      forbidden:
        'Anda tidak memiliki akses untuk memeriksa konfigurasi ini. Hubungi administrator.',
      invalid:
        'Prasyarat ini tidak dapat diverifikasi. Minta pengelola aplikasi untuk memeriksa konfigurasinya.',
    },
    permissionManagement: 'Manajemen izin',
    defaultAccess: {
      title: 'Cakupan data default',
    },
    identityConflict: 'Email atau nama pengguna ini sudah digunakan.',
    signInAgain: 'Masuk lagi',
    title: 'Pengaturan sistem',
    back: 'Kembali',
    navigation: 'Navigasi pengaturan',
    personal: {
      title: 'Pengaturan pribadi',
      navigation: 'Navigasi pengaturan pribadi',
      empty: 'Belum ada pengaturan pribadi.',
      appearance: {
        title: 'Preferensi',
        description: 'Pilih bahasa antarmuka, skema warna, dan tema.',
        pageDescription:
          'Pilih bahasa antarmuka, skema warna, dan tema Anda sendiri. Perubahan hanya berlaku untuk akun Anda.',
        languageSection: 'Bahasa',
        language: 'Bahasa antarmuka',
        appearanceSection: 'Skema warna dan tema',
        preset: 'Tema',
      },
    },
    home: {
      empty: 'Belum ada pengaturan yang tersedia untuk Anda.',
    },
    permissionManagementDescription:
      'Atur apa yang dapat dibuka dan dilakukan setiap peran, serta data yang dapat dilihatnya.',
    users: 'Pengguna',
    roles: 'Peran dan izin',
    newUser: 'Pengguna baru',
    newRole: 'Peran baru',
    editRole: 'Edit peran',
    name: 'Nama',
    enabled: 'Aktif',
    disabled: 'Nonaktif',
    cancel: 'Batal',
    saving: 'Menyimpan…',
    confirm: 'Konfirmasi',
    discardTitle: 'Buang perubahan?',
    discardHint: 'Perubahan Anda yang belum disimpan akan hilang.',
    failed: 'Permintaan tidak dapat diselesaikan. Coba lagi.',
    invalidRequest:
      'Beberapa nilai tidak valid. Periksa masukan atau filter Anda, lalu coba lagi.',
    retry: 'Coba lagi',
    loading: 'Memuat',
    denied: 'Anda tidak memiliki akses. Hubungi administrator.',
    missing: 'Data ini tidak ada atau telah dihapus.',
    conflict:
      'Permintaan bertentangan dengan data saat ini. Tinjau data terbaru sebelum mencoba lagi.',
    sessionEnded: 'Sesi Anda telah berakhir. Masuk lagi.',
    access: 'Akses',
    open: 'Buka pengaturan sistem',
    leave: 'Keluar dari pengaturan sistem',
    search: 'Cari pengaturan',
    clearSearch: 'Hapus pencarian',
    noMatches: 'Tidak ada pengaturan yang cocok',
  },
  'auth.passwordResetSuccess':
    'Kata sandi Anda telah diatur ulang. Masuk dengan kata sandi baru Anda.',
  'auth.requestNewResetLink': 'Minta tautan atur ulang baru',
  formFeedback: {
    required: 'Isi kolom ini.',
    invalidValue: 'Periksa nilai ini.',
    field: 'Nilai ini ditolak. Periksa lalu coba lagi.',
    invalid: 'Periksa kolom yang ditandai lalu coba lagi.',
    failed: 'Tidak dapat menyimpan. Masukan Anda tetap tersimpan. Coba lagi.',
    network:
      'Tidak dapat terhubung. Periksa koneksi Anda lalu coba lagi. Masukan Anda tetap tersimpan.',
    denied:
      'Akses Anda saat ini tidak memungkinkan pengiriman formulir ini. Masukan Anda tetap tersimpan.',
  },
  'deviceApproval.title': 'Otorisasi perangkat',
  'deviceApproval.description':
    'Baris perintah atau perangkat lain meminta untuk masuk sebagai Anda. Setujui hanya jika Anda sendiri yang memulai proses masuk ini.',
  'deviceApproval.enterCode': 'Masukkan kode yang ditampilkan perangkat Anda.',
  'deviceApproval.codeLabel': 'Kode',
  'deviceApproval.continue': 'Lanjutkan',
  'deviceApproval.checking': 'Memeriksa kode…',
  'deviceApproval.confirm':
    'Pastikan kode ini sama dengan yang ditampilkan perangkat Anda.',
  'deviceApproval.client': 'Diminta oleh {{client}}',
  'deviceApproval.approve': 'Setujui',
  'deviceApproval.approving': 'Menyetujui…',
  'deviceApproval.deny': 'Tolak',
  'deviceApproval.denying': 'Menolak…',
  'deviceApproval.approved':
    'Perangkat disetujui. Kembali ke terminal Anda untuk melanjutkan; Anda dapat menutup halaman ini.',
  'deviceApproval.denied':
    'Permintaan ditolak. Perangkat tidak masuk; Anda dapat menutup halaman ini.',
  'deviceApproval.expired':
    'Kode ini sudah kedaluwarsa. Mulai lagi proses masuk di perangkat Anda.',
  'deviceApproval.invalid':
    'Kode ini tidak valid. Cocokkan dengan perangkat Anda dan coba lagi.',
  'deviceApproval.notYours': 'Kode ini sedang disetujui oleh akun lain.',
  'deviceApproval.error': 'Terjadi kesalahan. Coba lagi.',
  'deviceApproval.retry': 'Coba lagi',
  'deviceApproval.otherCode': 'Masukkan kode lain',
  'auth.welcome': 'Selamat datang kembali',
  'auth.loginDescription':
    'Masuk dengan nama pengguna atau email dan kata sandi Anda.',
  'auth.registerTitle': 'Buat akun',
  'auth.registerDescription': 'Buat akun untuk memulai.',
  'auth.registrationAccepted': 'Permintaan pendaftaran dikirim',
  'auth.registrationGuidance':
    'Coba masuk dengan nama pengguna dan kata sandi yang Anda kirim. Jika email ini sudah memiliki akun, data baru tidak akan berlaku. Masuk dengan akun asli Anda atau pulihkan kata sandi. Ikuti petunjuk verifikasi dari aplikasi sebelum masuk.',
  'auth.forgotTitle': 'Lupa kata sandi',
  'auth.forgotDescription':
    'Masukkan email Anda dan kami akan mengirim tautan atur ulang jika akunnya ada.',
  'auth.passwordResetUnavailable':
    'Atur ulang kata sandi mandiri tidak diaktifkan. Hubungi administrator untuk mengatur ulang kata sandi Anda.',
  'auth.capabilityLoadFailed':
    'Tidak dapat memeriksa ketersediaan atur ulang kata sandi.',
  'auth.retry': 'Coba lagi',
  'auth.loading': 'Memuat',
  'auth.resetDescription': 'Pilih kata sandi baru untuk akun Anda.',
  'auth.resetTitle': 'Atur ulang kata sandi',
  'auth.identifier': 'Nama pengguna atau email',
  'auth.password': 'Kata sandi',
  'auth.signIn': 'Masuk',
  'auth.signingIn': 'Sedang masuk…',
  'auth.hidePassword': 'Sembunyikan kata sandi',
  'auth.showPassword': 'Tampilkan kata sandi',
  'auth.forgotLink': 'Lupa kata sandi?',
  'auth.noAccount': 'Belum punya akun?',
  'auth.signUp': 'Daftar',
  'auth.createAccount': 'Buat akun',
  'auth.creatingAccount': 'Membuat akun…',
  'auth.name': 'Nama',
  'auth.username': 'Nama pengguna',
  'auth.email': 'Email',
  'auth.confirmPassword': 'Konfirmasi kata sandi',
  'auth.existingAccount': 'Sudah punya akun?',
  'auth.passwordMismatch': 'Kata sandi tidak cocok.',
  'auth.resetting': 'Mengatur ulang…',
  'auth.newPassword': 'Kata sandi baru',
  'auth.confirmNewPassword': 'Konfirmasi kata sandi baru',
  'auth.invalidResetLink':
    'Tautan atur ulang kata sandi ini tidak valid atau sudah kedaluwarsa.',
  'auth.backToSignIn': 'Kembali ke halaman masuk',
  'auth.sendResetLink': 'Kirim tautan atur ulang',
  'auth.sending': 'Mengirim…',
  'auth.resetSent': 'Jika akunnya ada, tautan atur ulang telah dikirim.',
  'auth.rememberPassword': 'Ingat kata sandi Anda?',
  'auth.methods': 'Metode masuk',
  'auth.or': 'Atau lanjutkan dengan',
  'auth.continueWith': 'Lanjutkan dengan {provider}',
  'auth.about': 'Tentang aplikasi ini',
  'auth.platform': 'Platform aplikasi berbasis AI',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Bangun sistem bisnis yang andal',
  'auth.marketingDescription':
    'Beri AI kerangka frontend yang fleksibel untuk membentuk setiap pengalaman, sementara NocoBase mengamankan data, izin, dan tata kelola di bawahnya.',
  'auth.frontend': 'Frontend berbasis AI',
  'auth.frontendDescription':
    'Susun antarmuka dengan bebas di atas kerangka yang fleksibel.',
  'auth.foundation': 'Fondasi NocoBase',
  'auth.foundationDescription':
    'Data, kontrol akses, dan tata kelola yang andal.',
  'auth.extensible': 'Dapat diperluas',
  'auth.extensibleDescription':
    'Sesuaikan melalui konfigurasi, titik ekstensi, plugin, atau dengan mengambil alih berkas sumber tertentu.',
  'auth.marketingFooter': 'Bebas di atas. Yakin di bawah.',
  'status.loading': 'Memuat',
  'status.refreshing': 'Memperbarui',
  'status.loadingPage': 'Memuat halaman',
  'status.denied': 'Akses ditolak',
  'status.pageFailed': 'Tidak dapat memuat halaman',
  'status.retry': 'Coba lagi',
  'status.reloadPage': 'Muat ulang halaman',
  'status.retryFailedDescription':
    'Masih belum dapat dimuat. Memuat ulang seluruh halaman mungkin membantu; perubahan yang belum disimpan di halaman ini bisa hilang.',
  'navigation.brandHome': 'Beranda {{title}}',
  'routeOverlay.close': 'Tutup',
  'routeOverlay.discardTitle': 'Buang perubahan?',
  'routeOverlay.discardDescription':
    'Perubahan Anda belum disimpan dan akan hilang.',
  'routeOverlay.keepEditing': 'Lanjutkan mengedit',
  'routeOverlay.discard': 'Buang',
  'status.deniedDescription':
    'Anda tidak memiliki izin untuk mengakses {{label}}.',
  'status.deniedPage': 'Anda tidak memiliki izin untuk membuka halaman ini.',
  'status.routeFailedDescription':
    'Rute {{label}} dari {{packageName}} tidak dapat dimuat.',
  shell: {
    basedOnTemplate: 'Berdasarkan template {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Bangun dengan AI. Bangun di atas NocoBase.',
  },
  home: {
    platform: 'Bangun sistem bisnis yang andal dengan AI + NocoBase',
    title: 'Jelaskan, dan agen Anda yang membangunnya',
    description:
      'Aplikasi ini dikembangkan dengan berbicara kepada agen coding Anda. Sampaikan kebutuhan bisnis dengan bahasa sehari-hari, dan agen akan menulis halaman, model data, API, dan proses bisnis di proyek ini.',
    steps: {
      describe: {
        title: 'Jelaskan kebutuhan',
        description:
          'Sebutkan siapa penggunanya, data apa yang disimpan, dan apa yang harus terjadi.',
      },
      build: {
        title: 'Biarkan agen membangun',
        description:
          'Agen membaca proyek ini dan kapabilitas bawaannya, lalu menulis kodenya.',
      },
      review: {
        title: 'Periksa dan sempurnakan',
        description:
          'Muat ulang halaman untuk mencobanya, lalu minta perubahan dengan cara yang sama.',
      },
    },
    example: {
      title: 'Coba permintaan seperti ini',
      text: 'Buat aplikasi pesanan pembelian.\n\nSebuah pesanan memiliki nomor, barang, pemohon, jumlah, dan status persetujuan. Pemohon membuat pesanan dan hanya melihat pesanan miliknya; peninjau melihat semua pesanan yang menunggu dan menyetujui atau menolaknya.\nSetelah ada keputusan, beri tahu pemohon di kotak masuk dengan tautan ke pesanan tersebut.',
      hint: 'Tempelkan ke Claude Code, Codex, Cursor, atau agen coding apa pun yang dibuka di proyek ini.',
    },
    capabilitiesTitle: 'Kapabilitas bawaan',
    capabilitiesDescription:
      'Fitur-fitur ini siap digunakan, dan agen Anda memakainya kembali saat membangun bisnis.',
    prompt: {
      copy: 'Salin',
      copiedShort: 'Disalin',
      copied: 'Prompt disalin',
      copyFailed:
        'Tidak dapat menyalin. Pilih teksnya dan salin secara manual.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Fitur ini disertakan dalam aplikasi, dan agen Anda memakainya kembali saat mengembangkan. Yang bertanda “Belum diaktifkan” sudah terpasang: buka salah satunya untuk melihat cara mengaktifkannya.',
    notEnabled: 'Belum diaktifkan',
    notEnabledLabel: '{{title}}, belum diaktifkan. Lihat cara mengaktifkannya',
    capabilities: {
      approvals: {
        title: 'Persetujuan',
        description:
          'Ajukan dan proses persetujuan, tinjau catatannya, dan kelola alur persetujuan berversi.',
      },
      auth: {
        title: 'Autentikasi',
        description:
          'Masuk, pendaftaran, atur ulang kata sandi, verifikasi dua faktor, dan single sign-on perusahaan.',
      },
      authorization: {
        title: 'Izin',
        description:
          'Kendalikan siapa yang dapat membuka halaman mana, melakukan tindakan apa, dan melihat data apa.',
      },
      workflow: {
        title: 'Alur kerja',
        description:
          'Pindahkan data bisnis antartahap, dengan jeda tunggu, batas waktu, dan percobaan ulang.',
      },
      scheduler: {
        title: 'Tugas terjadwal',
        description:
          'Jalankan pekerjaan bisnis sesuai jadwal, dan lihat kapan tiap tugas berjalan berikutnya serta hasilnya.',
      },
      notification: {
        title: 'Notifikasi',
        description:
          'Kirim pesan melalui kotak masuk, email, atau bot obrolan saat peristiwa bisnis terjadi.',
      },
      mail: {
        title: 'Email',
        description:
          'Hubungkan kotak surat Gmail, Microsoft 365, atau IMAP untuk membaca, membalas, dan mengirim email bisnis.',
      },
      file: {
        title: 'Penyimpanan file',
        description:
          'Pilih tempat penyimpanan lampiran dan file yang diunggah.',
      },
      agents: {
        title: 'AI Agent',
        description:
          'Asisten bawaan untuk diajak mengobrol, dengan skill, pilihan model, dan pelacakan penggunaan.',
      },
      knowledge: {
        title: 'Basis pengetahuan',
        description:
          'Susun dokumen dan pedoman tim, cari berdasarkan makna, dan berikan sebagai konteks kepada AI Agent.',
      },
      users: {
        title: 'Pengguna',
        description: 'Undang anggota serta kelola akun dan departemen.',
      },
      apiKeys: {
        title: 'Kunci API',
        description:
          'Terbitkan kunci untuk integrasi dan skrip, lalu tinjau atau cabut kapan saja.',
      },
      databaseExplorer: {
        title: 'Database Explorer',
        description:
          'Telusuri tabel, field, indeks, dan batasan basis data aplikasi (read-only).',
      },
      appearance: {
        title: 'Tampilan dan bahasa',
        description:
          'Ganti tema, mode terang atau gelap, dan bahasa antarmuka.',
      },
    },
  },
  appearance: {
    title: 'Tampilan',
    mode: 'Skema warna',
    preset: 'Tema',
    light: 'Terang',
    dark: 'Gelap',
    system: 'Sistem',
    themes: {
      default: 'Lega',
      compact: 'Ringkas',
    },
    saveFailed: 'Tidak dapat menyimpan preferensi Anda. Silakan coba lagi.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Selesai',
    close: 'Tutup',
    save: 'Simpan',
    cancel: 'Batal',
    confirm: 'Konfirmasi',
    language: 'Bahasa',
  },
  notices: {
    serverLocaleFallback:
      'Server tidak mendukung bahasa ini, jadi pesan server akan menggunakan bahasa Inggris.',
    languageChangeFailed:
      'Tidak dapat menyelesaikan penggantian bahasa. Silakan coba lagi.',
  },
  account: {
    signOutFailed: 'Tidak dapat keluar. Silakan coba lagi.',
    openMenu: 'Buka menu akun',
    fallback: 'Akun',
    signOut: 'Keluar',
    signingOut: 'Sedang keluar…',
  },
  navigation: {
    resources: 'Sumber daya',
    home: 'Beranda',
    open: 'Buka navigasi',
    close: 'Tutup navigasi',
    expand: 'Bentangkan navigasi',
    collapse: 'Ciutkan navigasi',
    toggle: 'Bentangkan atau ciutkan navigasi',
    label: 'Navigasi aplikasi',
    description: 'Buka halaman aplikasi ini.',
    breadcrumb: 'Jejak navigasi',
    breadcrumbMore: 'Tampilkan tingkat di antaranya',
    moreActions: 'Tindakan lainnya',
    back: 'Kembali',
    backTo: 'Kembali ke {{label}}',
  },
  dataTable: {
    noResults: 'Tidak ada hasil.',
    sortAscending: 'Naik',
    sortDescending: 'Turun',
    sort: 'Urutkan',
    sortBy: 'Urutkan menurut',
    filters: 'Filter',
    filtersApplied: 'Filter ({{count}})',
    selectPage: 'Pilih semua di halaman ini',
    hideColumn: 'Sembunyikan',
    view: 'Tampilan',
    toggleColumns: 'Tampilkan/sembunyikan kolom',
    selectedCount: '{{selected}} dari {{total}} baris dipilih.',
    rowsPerPage: 'Baris per halaman',
    pageOf: 'Halaman {{page}} dari {{pageCount}}',
    firstPage: 'Ke halaman pertama',
    previousPage: 'Ke halaman sebelumnya',
    nextPage: 'Ke halaman berikutnya',
    lastPage: 'Ke halaman terakhir',
    filter: 'Filter',
    conditionField: 'Bidang',
    conditionOp: 'Kondisi',
    conditionValue: 'Nilai',
    addCondition: 'Tambah filter',
    removeCondition: 'Hapus {{condition}}',
    ops: {
      eq: 'adalah',
      ne: 'bukan',
      contains: 'berisi',
      gte: 'paling sedikit',
      lte: 'paling banyak',
      empty: 'kosong',
      notEmpty: 'tidak kosong',
    },
    resizeColumn:
      'Seret untuk mengubah lebar; klik dua kali untuk menyesuaikan isi',
  },
  datePicker: {
    placeholder: 'Pilih tanggal',
    rangePlaceholder: 'Pilih rentang tanggal',
    clear: 'Hapus',
  },
  'network.offline': 'Anda sedang offline. Periksa koneksi jaringan Anda.',
  'network.unstable':
    'Koneksi jaringan tidak stabil, sehingga halaman belum dapat diperbarui otomatis. Menyambung kembali…',
  'network.retry': 'Coba lagi sekarang',
  'network.showMore': 'Tampilkan pemberitahuan lengkap',
  'network.showLess': 'Tampilkan lebih sedikit',
  'navigation.contentFailed': 'Tidak dapat memuat navigasi ini.',
};

export default system;
