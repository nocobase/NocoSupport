import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in id-ID. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Penjelajah basis data',
    description: 'Telusuri koneksi basis data, tabel, dan field aplikasi.',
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
    tablesMatched_one: '{{count}} dari {{total}} tabel cocok',
    tablesMatched_other: '{{count}} dari {{total}} tabel cocok',
    loadingTables_one: 'Memuat tabel… {{count}} sudah dibaca',
    loadingTables_other: 'Memuat tabel… {{count}} sudah dibaca',
    truncated_one:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel ini.',
    truncated_other:
      'Hanya {{count}} tabel pertama yang ditampilkan; pencarian hanya mencakup tabel-tabel ini.',
    partial_one:
      'Pemuatan berhenti setelah {{count}} tabel; pencarian hanya mencakup tabel-tabel ini.',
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
    searchFields: 'Cari berdasarkan nama, judul, atau tipe field',
    fieldCount_one: '{{count}} field',
    fieldCount_other: '{{count}} field',
    fieldsMatched_one: '{{count}} dari {{total}} field cocok',
    fieldsMatched_other: '{{count}} dari {{total}} field cocok',
    column: {
      field: 'Field',
      type: 'Tipe',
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
      noResults: 'Tidak ada hasil',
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
    empty: 'Belum ada data',
    noResults: 'Tidak ada hasil',
    forbidden: 'Akses ditolak',
    unauthenticated: 'Sesi telah berakhir',
    failed: 'Tidak dapat memuat daftar',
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
    workflows: {
      title: 'Manajemen alur kerja',
      description: 'Lihat definisi alur kerja dan riwayat eksekusi.',
      definitions: 'Definisi',
      executions: 'Eksekusi',
      managementHint:
        'Di repositori proyek Anda, beri tahu Agen alur kerja yang ingin Anda buat, ubah, atau hapus.',
      documentation: 'Lihat dokumentasi',
      emptyExecutions: 'Belum ada eksekusi alur kerja yang tercatat.',
    },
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
      kindBusiness: 'operasi bisnis',
      kindTable: 'tabel data',
      kindLabel: '{{title}} ({{kind}})',
      noResourcesShort: 'Tidak ada objek yang dapat dikonfigurasi',
      scopeInvalid:
        'Pilih cakupan data yang valid atau lengkapi kondisi filternya.',
      deleteChanged:
        'Aturan ini telah diubah atau dihapus. Daftar telah dimuat ulang; periksa lagi sebelum menghapus.',
      filterDescription:
        'Terapkan kondisi pada draf aturan ini, lalu simpan aturan agar kondisinya berlaku.',
      fieldLabels: {
        name: 'Nama',
        id: 'ID',
      },
      delete: 'Hapus',
      title: 'Cakupan data default',
      description:
        'Menambahkan akses data bagi pengguna yang memiliki izin operasi, digabungkan dengan cakupan dari peran dan tetap tunduk pada aturan pembatasan.',
      manage: 'Kelola cakupan data default',
      new: 'Cakupan default baru',
      edit: 'Detail cakupan default',
      resource: 'Objek bisnis',
      chooseResource: 'Pilih objek bisnis',
      action: 'Operasi',
      scope: 'Cakupan data',
      scopes: 'Operasi dan cakupan data',
      none: 'Tanpa cakupan default',
      all: 'Semua data',
      custom: 'Filter kustom',
      records: 'Data terpilih ({{count}})',
      retained: 'Pertahankan konfigurasi yang ada',
      search: 'Cari objek bisnis atau kunci',
      noResources:
        'Setiap objek bisnis yang tersedia sudah memiliki aturan default, atau tidak ada objek yang dapat dikonfigurasi.',
      unsupported:
        'Aturan ini berisi konfigurasi yang tidak ada di katalog plugin saat ini. Konfigurasi tersebut dipertahankan dan hanya dapat dilihat.',
      changed:
        'Aturan ini diubah atau dihapus saat Anda mengedit. Muat ulang sebelum menyimpan. Draf Anda belum disimpan.',
      duplicate:
        'Kunci atau objek bisnis ini sudah memiliki aturan default. Gunakan kunci lain atau edit aturan yang ada.',
      invalid:
        'Konfigurasi tidak diterima. Periksa objek bisnis, operasi, dan cakupan datanya.',
      keyRequired: 'Masukkan kunci selain options, subjects, atau records.',
      resourceRequired: 'Pilih objek bisnis.',
      reload: 'Muat ulang aturan',
      saved: 'Cakupan default “{{name}}” disimpan',
      deleted: 'Cakupan default “{{name}}” dihapus',
      deleteTitle: 'Hapus cakupan default “{{name}}”?',
      deleteHint:
        'Ini menghapus akses dasar yang diberikan aturan ini. Pemberian dari peran dan aturan lain tetap ada. Tindakan ini tidak dapat dibatalkan.',
      back: 'Kembali ke cakupan default',
      open: 'Lihat / edit',
    },
    scopeHintFor: 'Tentang rentang data untuk {{name}}',
    scopeExplanation:
      'Setiap rentang berlaku untuk datanya masing-masing. Operasinya juga harus lolos pemeriksaan otorisasinya.',
    noAdditionalScopeHint:
      'Peran ini tidak menambahkan data. Akses sebenarnya juga bergantung pada peran lain serta aturan default, berbagi, dan pembatasan.',
    systemToolsHint:
      'Kelola konfigurasi dan alat sistem. Periksa kemampuan yang dicakup setiap tindakan sebelum memberikan akses.',
    userAccountsHint:
      'Kelola informasi pengguna, keamanan akun, dan penetapan peran. Periksa setiap izin secara terpisah.',
    businessOperationsHint:
      'Pilih operasi yang dapat dilakukan peran ini dan data yang dapat digunakan setiap operasi.',
    roleAssignment: 'Penetapan peran',
    accountSecurity: 'Keamanan akun',
    userInformation: 'Informasi pengguna',
    unnamedPage: 'Halaman tanpa nama ({{path}})',
    revokeRoles: 'Cabut peran',
    keyConflict: 'Kunci peran ini sudah digunakan.',
    userPermissions: 'Pengguna dan akun',
    readUsers: 'Lihat pengguna',
    createUsers: 'Buat pengguna',
    updateUsers: 'Edit pengguna',
    inviteUsers: 'Undang pengguna',
    deleteUsers: 'Hapus pengguna',
    resetUserPassword: 'Atur ulang kata sandi',
    assignRole: 'Tetapkan peran',
    actionSaved: 'Akses untuk "{{name}}" diperbarui',
    identityConflict: 'Email atau nama pengguna ini sudah digunakan.',
    signInAgain: 'Masuk lagi',
    reload: 'Muat ulang peran',
    title: 'Pengaturan sistem',
    back: 'Kembali',
    navigation: 'Navigasi pengaturan',
    personal: {
      title: 'Pengaturan pribadi',
      navigation: 'Navigasi pengaturan pribadi',
      empty: 'Belum ada pengaturan pribadi.',
      appearance: {
        title: 'Preferensi',
        description:
          'Pilihan yang sama dengan Bahasa dan Tema di menu akun; berlaku untuk Anda di browser ini.',
      },
    },
    home: {
      empty: 'Belum ada pengaturan yang tersedia untuk Anda.',
    },
    permissionManagementDescription:
      'Atur apa yang dapat dibuka dan dilakukan setiap peran, serta data yang dapat dilihatnya.',
    users: 'Pengguna',
    roles: 'Peran dan izin',
    rolesDescription:
      'Tentukan apa yang dapat diakses dan dilakukan setiap peran.',
    roleSearch: 'Cari nama peran',
    newUser: 'Pengguna baru',
    editUserFor: 'Edit {{name}}',
    newRole: 'Peran baru',
    editRole: 'Edit peran',
    name: 'Nama',
    username: 'Nama pengguna',
    email: 'Email',
    password: 'Kata sandi awal',
    roleType: 'Jenis peran',
    roleName: 'Nama peran',
    key: 'Kunci',
    status: 'Status',
    actions: 'Tindakan',
    actionsFor: 'Tindakan untuk {{name}}',
    all: 'Semua status',
    enabled: 'Aktif',
    disabled: 'Nonaktif',
    clear: 'Hapus filter',
    noResults: 'Tidak ada hasil yang cocok',
    clearHint: 'Coba pencarian lain atau hapus filter.',
    noUsers: 'Belum ada pengguna',
    noRoles: 'Belum ada peran',
    create: 'Buat',
    edit: 'Edit',
    save: 'Simpan',
    cancel: 'Batal',
    saving: 'Menyimpan…',
    confirm: 'Konfirmasi',
    enable: 'Aktifkan',
    disable: 'Nonaktifkan',
    revokeSessions: 'Cabut sesi',
    created: 'Pengguna "{{name}}" dibuat',
    saved: '"{{name}}" disimpan',
    rolesSaved: 'Peran "{{name}}" diperbarui',
    required: 'Masukkan nilai untuk kolom ini',
    protected: 'Dilindungi',
    custom: 'Kustom',
    protectedHint:
      'Peran ini dilindungi. Hanya perubahan yang diizinkan secara eksplisit yang tersedia.',
    unsaved: 'Perubahan belum disimpan',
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
    previous: 'Sebelumnya',
    next: 'Berikutnya',
    total_one: '{{count}} pengguna',
    total_other: '{{count}} pengguna',
    access: 'Akses',
    expandPermissionGroup: 'Bentangkan {{name}}',
    collapsePermissionGroup: 'Ciutkan {{name}}',
    pagesOutsideNavigation: 'Halaman di luar navigasi',
    configurationPermissions: 'Izin konfigurasi',
    configurationPermissionsHint:
      'Mengatur akses dan tindakan untuk pengaturan sistem, pengelolaan pengguna, dan konfigurasi bisnis. Hanya fitur aplikasi yang benar-benar ada yang ditampilkan.',
    permissionSearch: 'Cari kategori, grup, atau izin',
    permissionAll: 'Semua',
    permissionGranted: 'Diberikan',
    permissionUngranted: 'Belum diberikan',
    permissionStatus: 'Status otorisasi',
    permissionClearSearch: 'Hapus pencarian',
    permissionCollapseAll: 'Ciutkan semua',
    permissionExpandAll: 'Bentangkan semua',
    enabledOnly: 'Hanya yang aktif',
    noPermissions: 'Tidak ada izin untuk dikonfigurasi',
    permissionEmptyHint:
      'Minta pengembang aplikasi membuka izin yang dapat dikonfigurasi untuk peran ini.',
    permissionReadOnlyHint: 'Izin ini hanya baca.',
    permissionManagedHint: 'Izin ini dikelola oleh aplikasi.',
    permissionSaveHint: 'Perubahan izin berlaku setelah disimpan.',
    permissionCategories: 'Kategori izin',
    selectAllPermissions: 'Semua',
    dataRanges: 'Rentang data ({{count}})',
    selectVisiblePermissions: 'Pilih izin yang terlihat di {{name}}',
    permissionSummary: '{{enabled}} dari {{total}} aktif',
    preservedRecordScope: 'Pertahankan konfigurasi yang ada',
    noRecordScope: 'Gunakan aturan default',
    permissionFilter: {
      limit: 'Maksimal 20 kondisi',
      configure: 'Kondisi',
      title: 'Konfigurasi filter data',
      description:
        'Terapkan kondisi pada draf peran, lalu simpan peran agar kondisinya berlaku.',
      all: 'Cocok dengan semua kondisi',
      any: 'Cocok dengan salah satu kondisi',
      field: 'Kolom',
      operator: 'Operator',
      valueType: 'Jenis nilai',
      value: 'Nilai',
      text: 'Teks',
      number: 'Angka',
      boolean: 'Boolean',
      true: 'Ya',
      false: 'Tidak',
      add: 'Tambah kondisi',
      remove: 'Hapus',
      cancel: 'Batal',
      apply: 'Terapkan',
      invalid:
        'Pilih kolom yang valid dan lengkapi semua nilai. Sertakan minimal satu kondisi.',
      advanced:
        'Filter yang ada ini memakai kondisi lanjutan. Filter ini dipertahankan kecuali Anda mengonfigurasinya ulang secara eksplisit.',
      reconfigure: 'Konfigurasi ulang',
      operators: {
        $eq: 'Sama dengan',
        $ne: 'Tidak sama dengan',
        $includes: 'Berisi',
        $gt: 'Lebih dari',
        $gte: 'Minimal',
        $lt: 'Kurang dari',
        $lte: 'Maksimal',
        $empty: 'Kosong',
        $notEmpty: 'Tidak kosong',
      },
    },
    copyOfRole: '{{name}} (salinan)',
    selectRole: 'Pilih peran',
    duplicateRole: 'Duplikat sebagai peran baru',
    discardChanges: 'Buang perubahan',
    unrestrictedRole: 'Semua izin',
    openPage: 'Buka halaman',
    escalation: {
      roles:
        'Siapa pun yang dapat membuat atau mengubah peran dapat memberikan izin apa pun kepada peran mana pun, termasuk perannya sendiri. Server tidak membatasinya pada izin yang ia miliki, jadi berikan ini hanya kepada administrator tepercaya.',
      users:
        'Menetapkan peran memberi pengguna semua yang diizinkan oleh peran tersebut, termasuk peran administrator. Berikan ini hanya kepada administrator tepercaya.',
    },
    permissionEditor: {
      menusTab: 'Akses halaman',
      objectsTab: 'Operasi',
      settingsTab: 'Pengaturan sistem',
      tabCount: '{{count}} / {{total}}',
      noMenus: 'Tidak ada halaman',
      emptyPage:
        '“{{menu}}” terbuka untuk peran ini, tetapi peran ini belum dapat melihat {{object}}, sehingga halamannya kosong.',
      openView: 'Aktifkan “{{action}}”',
      opensWith: 'Ditampilkan bersama “{{action}}”',
      attention_one: '{{count}} halaman perlu diperhatikan',
      attention_other: '{{count}} halaman perlu diperhatikan',
      objects: 'Operasi',
      search: 'Cari objek atau operasi',
      clearSearch: 'Hapus pencarian',
      noResults: 'Tidak ada objek atau operasi yang cocok',
      empty:
        'Aplikasi ini belum mendeklarasikan operasi apa pun. Operasi seperti “Lihat pelanggan” dideklarasikan saat fitur bisnis dibuat, lalu muncul di sini untuk diaktifkan dengan cakupan data.',
      objectEnabled: '{{enabled}} dari {{total}} aktif',
      objectOff: 'Nonaktif',
      enableAll: 'Aktifkan semua',
      viewOnly: 'Hanya lihat',
      disableAll: 'Nonaktifkan semua',
      sameAsView: 'Sama dengan lihat ({{scope}})',
      sameAsObjectView: 'Sama dengan lihat {{object}} ({{scope}})',
      needsView: 'Memerlukan lihat {{object}}',
      scopeFor: 'Cakupan data {{action}}',
      scopeForSlot: '{{action}}: {{scope}}',
      managed: 'Dikelola oleh aplikasi',
      unrestrictedTitle: 'Semua izin (tanpa batasan)',
      unrestrictedDescription:
        'Peran ini membuka setiap halaman dan menjalankan setiap operasi pada semua data, termasuk halaman dan operasi yang ditambahkan nanti. Tidak ada yang perlu diatur.',
      confirmDisable_one:
        'Menonaktifkan {{actions}} juga menonaktifkan {{dependents}} yang bergantung padanya.',
      confirmDisable_other:
        'Menonaktifkan {{actions}} juga menonaktifkan {{dependents}} yang bergantung padanya.',
      confirm: 'Nonaktifkan',
      dismiss: 'Mengerti',
      noticeScopeReset_one:
        '{{actions}} kembali mengikuti cakupan lihat ({{view}}).',
      noticeScopeReset_other:
        '{{actions}} kembali mengikuti cakupan lihat ({{view}}).',
      noticeAutoEnabled: '{{actions}} yang diperlukan juga diaktifkan.',
      noticeStaysOff: '{{action}} tetap nonaktif.',
      noticeTurnOnFirst_one:
        'Ini memerlukan {{actions}}, yang tidak pernah diaktifkan secara otomatis. Aktifkan terlebih dahulu.',
      noticeTurnOnFirst_other:
        'Ini memerlukan {{actions}}, yang tidak pernah diaktifkan secara otomatis. Aktifkan terlebih dahulu.',
      noticeManagedRequirement_one:
        'Ini memerlukan {{actions}}, yang dikelola oleh aplikasi dan tidak dapat diaktifkan di sini.',
      noticeManagedRequirement_other:
        'Ini memerlukan {{actions}}, yang dikelola oleh aplikasi dan tidak dapat diaktifkan di sini.',
      noticeManagedDependent_one:
        'Tidak ada yang dinonaktifkan: {{actions}} dikelola oleh aplikasi dan memerlukannya.',
      noticeManagedDependent_other:
        'Tidak ada yang dinonaktifkan: {{actions}} dikelola oleh aplikasi dan memerlukannya.',
    },
    recordScope: 'Cakupan data',
    levelFor: 'Cakupan "{{name}}"',
  },
  'auth.preparingSession': 'Menyiapkan sesi Anda…',
  'auth.connectionFailed': 'Tidak dapat terhubung',
  'auth.connectionFailedDescription':
    'Koneksi waktu nyata tidak dapat disiapkan. Coba lagi untuk masuk ke aplikasi, atau keluar.',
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
  'navigation.brandHome': 'Beranda NocoSupport',
  'navigation.brandApps': 'Aplikasi NocoBase',
  'routeOverlay.close': 'Tutup',
  'routeOverlay.discardTitle': 'Buang perubahan?',
  'routeOverlay.discardDescription':
    'Perubahan Anda belum disimpan dan akan hilang.',
  'routeOverlay.keepEditing': 'Lanjutkan mengedit',
  'routeOverlay.discard': 'Buang',
  'status.deniedDescription':
    'Anda tidak memiliki izin untuk mengakses {{label}}.',
  'status.routeFailedDescription':
    'Rute {{label}} dari {{packageName}} tidak dapat dimuat.',
  shell: {
    basedOnTemplate: 'Berdasarkan template {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Bangun sistem bisnis yang andal',
  },
  home: {
    platform: 'NocoBase · Platform aplikasi berbasis AI',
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
      'Agen Anda langsung menggunakan ini alih-alih membangunnya dari nol. Buka salah satunya untuk mendapatkan prompt yang dapat Anda edit dan salin.',
    viewPrompts: 'Lihat prompt ({{count}})',
    prompt: {
      label: 'Prompt',
      hint: 'Edit prompt agar sesuai dengan bisnis Anda sebelum menyalin. Perubahan tidak disimpan setelah dialog ditutup.',
      copy: 'Salin',
      copiedShort: 'Disalin',
      copied: 'Prompt disalin',
      copyFailed:
        'Tidak dapat menyalin. Pilih teksnya dan salin secara manual.',
      reset: 'Pulihkan bawaan',
    },
    capabilities: {
      auth: {
        title: 'Autentikasi',
        description:
          'Masuk, pendaftaran, atur ulang kata sandi, dan single sign-on perusahaan.',
        prompts: {
          disableSignUp: {
            label: 'Tutup pendaftaran',
            text: 'Aplikasi ini hanya untuk karyawan perusahaan. Administrator membuat semua akun.\nNonaktifkan pendaftaran mandiri dan hapus tautan pendaftaran dari halaman masuk.\nKaryawan yang sudah ada tetap harus dapat masuk dengan akun dan kata sandi mereka.\nPertahankan tautan lupa kata sandi.',
          },
          companySso: {
            label: 'SSO perusahaan',
            text: 'Izinkan karyawan masuk dengan platform identitas perusahaan kami menggunakan OIDC.\n\nPertahankan masuk dengan akun dan kata sandi, lalu tambahkan tombol Akun perusahaan.\nTombol tersebut membuka platform identitas perusahaan. Setelah berhasil masuk, kembali ke beranda aplikasi.\n\nIzinkan masuk pertama kali membuat akun aplikasi, yang diidentifikasi dengan pengenal pengguna platform yang stabil.\nJangan menautkan akun secara otomatis dengan mencocokkan nama atau email. Akun baru menggunakan izin bawaan aplikasi.\n\nSebutkan informasi yang harus diberikan administrator platform identitas dan URL callback yang perlu mereka daftarkan.',
          },
          apiKeys: {
            label: 'Kunci API',
            text: 'Tambahkan entri Kunci integrasi ke menu pengguna, menggunakan kapabilitas kunci API bawaan aplikasi.\nKaryawan hanya mengelola kunci yang mereka buat, dengan mengisi tujuan dan masa berlaku dalam hari.\nTampilkan kunci lengkap hanya sekali setelah dibuat, dengan pesan untuk segera menyalin dan menyimpannya.\nTampilkan nama, fragmen pengenal, status, masa berlaku, dan penggunaan terakhir setiap kunci, dan izinkan pencabutannya setelah konfirmasi.\nJangan pernah menampilkan kunci lengkap di daftar, log, atau detail.',
          },
        },
      },
      dataSources: {
        title: 'Sumber data',
        description:
          'Pilih database aplikasi dan gunakan data bisnis dari database eksternal yang sudah ada.',
        prompts: {
          postgres: {
            label: 'Ganti database',
            text: 'Ganti database aplikasi dari SQLite ke PostgreSQL.\nBaca detail koneksi dari konfigurasi runtime server, bukan dari kode sumber.\nJelaskan driver database mana yang perlu dipasang dan pengaturan mana yang perlu diisi, serta ingatkan saya bahwa data yang sudah ada tidak dimigrasikan secara otomatis.',
          },
          externalDatabase: {
            label: 'Database eksternal',
            text: 'Hubungkan database keuangan perusahaan yang sudah ada sebagai sumber data eksternal hanya-baca; jangan ubah tabelnya.\nCocokkan data berdasarkan nomor pemasok dan tambahkan bagian Penyelesaian di detail pemasok yang menampilkan siklus penyelesaian, batas kredit, dan status penyelesaian, dengan label sumbernya.\nTetap baca detail kontak pemasok dari database aplikasi, dan baca data penyelesaian langsung dari database eksternal tanpa mengimpornya.\nBaca kredensial koneksi dari konfigurasi runtime server.',
          },
        },
      },
      authorization: {
        title: 'Izin',
        description:
          'Atur siapa yang dapat membuka halaman mana, menjalankan tindakan mana, dan melihat data mana.',
        prompts: {
          jobs: {
            label: 'Jabatan',
            text: 'Buat jabatan Pemohon pembelian dan Peninjau pesanan untuk aplikasi.\nPemohon pembelian dapat membuka halaman pesanan dan melihat pesanan yang mereka ajukan.\nPeninjau pesanan dapat membuka halaman pesanan, melihat pesanan, serta menyetujui atau menolak pesanan yang menunggu.\nHanya administrator aplikasi yang dapat mengubah izin dan penugasan.\nGunakan kapabilitas otorisasi aplikasi yang sudah ada agar administrator dapat menyesuaikan izin dan menugaskan orang nanti.',
          },
          dataScopes: {
            label: 'Cakupan data',
            text: 'Izinkan pemohon pembelian hanya melihat pesanan mereka sendiri, menggunakan kolom pemohon pada pesanan untuk menentukan kepemilikan.\nPeninjau pesanan dapat melihat semua pesanan dan memproses persetujuan yang menunggu.\nAdministrator dapat menyesuaikan cakupan tampilan pesanan setiap jabatan di set izinnya.',
          },
          restrictions: {
            label: 'Pembatasan',
            text: 'Bob untuk sementara membantu meninjau pesanan pembelian dan hanya boleh melihat pesanan senilai 2.000 atau kurang.\nTambahkan batas jumlah pada tindakan Lihat pesanan miliknya, dengan tetap mempertahankan jabatan dan cakupan datanya yang sudah ada.\nTerapkan batas tersebut pada pesanannya sendiri dan pesanan yang dibagikan kepadanya.\nAdministrator dapat mengubah jumlahnya atau menghapus aturan; sebelum menghapus, jelaskan bahwa cakupan yang dapat dilihatnya mungkin bertambah.',
          },
        },
      },
      workflow: {
        title: 'Alur kerja',
        description:
          'Gerakkan data bisnis melalui tahap-tahap, dengan penantian, batas waktu, percobaan ulang, dan riwayat siapa melakukan apa.',
        prompts: {
          stages: {
            label: 'Tahap',
            text: 'Tambahkan proses pada pesanan pembelian: Menunggu persetujuan → Menunggu pembelian → Diterima → Selesai.\nPeninjau menyetujui atau menolak; penolakan wajib disertai alasan dan mengembalikan pesanan ke pemohon untuk direvisi dan diajukan ulang.\nSetelah pembeli melakukan pembelian, pesanan berstatus menunggu pembelian; konfirmasi pengiriman dengan tanda terima yang ditandatangani memindahkannya ke Diterima, dan konfirmasi pemohon menyelesaikannya.\nDetail pesanan hanya menawarkan tindakan tahap saat ini, dan pengeditan biasa tidak dapat mengubah tahap.\nPeriksa tahap dan informasi wajib di server, dan jangan pernah menimpa hasil yang sudah dikirim orang lain.',
          },
          backgroundExport: {
            label: 'Ekspor di latar belakang',
            text: 'Tambahkan halaman laporan pesanan yang mengekspor pesanan yang ada ke CSV.\nSetelah diajukan, ekspor menunggu untuk diproses, dibuat di latar belakang, dan selesai dengan tautan unduhan.\nTampilkan tahap saat ini, nama file, jumlah pesanan yang diekspor, serta catatan pengajuan dan pemrosesan sistem.\nCoba ulang pembuatan yang gagal sesuai aturan, dan simpan kegagalan akhir untuk ditangani pemiliknya; menjalankannya lagi tidak boleh membuat file laporan ganda.\nPertahankan kemajuan dan hasil tetap terlihat setelah halaman dimuat ulang, dan hanya izinkan orang yang berwenang untuk mengekspor pesanan.',
          },
          history: {
            label: 'Riwayat',
            text: 'Tampilkan tahap saat ini dan riwayat pemrosesan di detail pesanan.\nSetiap entri menunjukkan siapa yang bertindak, kapan, tindakannya, tahap sebelum dan sesudahnya, serta alasan penolakan atau tanda terima yang ditandatangani, jika ada.\nTandai tindakan yang dilakukan secara otomatis sebagai dilakukan oleh sistem.\nPertahankan kemajuan dan riwayat setelah halaman dimuat ulang, sehingga seluruh proses dapat ditinjau setelah selesai.',
          },
        },
      },
      scheduler: {
        title: 'Tugas terjadwal',
        description:
          'Jalankan pekerjaan bisnis pada waktu yang ditentukan, dan lihat jadwal berikutnya beserta hasilnya.',
        prompts: {
          reminder: {
            label: 'Pengingat harian',
            text: 'Tambahkan Pengingat pesanan tertunda ke aplikasi pesanan yang sudah ada.\n\nPukul 09.00 waktu Beijing setiap hari kerja, cari pesanan yang menunggu persetujuan, kelompokkan menurut peninjau, dan kirim satu notifikasi dalam aplikasi ke setiap peninjau.\nSertakan jumlah pesanan tertunda dan tautan ke daftar pesanan tertunda. Jangan kirim apa pun jika tidak ada pesanan tertunda.\nAdministrator dapat melihat jadwal dan catatan eksekusi, serta menjeda atau melanjutkan pengingat.',
          },
          weeklyReport: {
            label: 'Laporan mingguan',
            text: 'Pukul 08.00 waktu Beijing setiap Senin, buat ringkasan penjualan minggu lalu dan beri tahu manajer penjualan.\nSertakan pendapatan penjualan, jumlah pesanan, dan total per wilayah. Administrator dapat melihat tugas dan catatan eksekusinya.',
          },
        },
      },
      notification: {
        title: 'Notifikasi',
        description:
          'Kirim pesan dalam aplikasi, email, atau pesan bot grup saat sesuatu terjadi.',
        prompts: {
          inApp: {
            label: 'Pesan dalam aplikasi',
            text: 'Tambahkan persetujuan pesanan ke aplikasi saat ini dan beri tahu pemohon hasilnya melalui pesan dalam aplikasi.\n\nPesanan mencakup nomor, nama, pemohon, jumlah, dan status persetujuan.\nPemohon dapat melihat pesanan mereka sendiri. Peninjau dapat melihat pesanan yang menunggu serta menyetujui atau menolaknya. Gunakan kembali fitur pesanan dan persetujuan yang ada jika tersedia.\n\nSetelah disetujui atau ditolak, kirim satu pesan dalam aplikasi hanya kepada pemohon pesanan.\nJudulnya menunjukkan apakah pesanan disetujui atau ditolak. Isinya mencakup nomor pesanan, nama, dan hasil persetujuan.\nMengklik pesan membuka detail pesanan yang bersangkutan.\nJangan kirim selama persetujuan masih menunggu. Beri tahu hanya sekali untuk hasil persetujuan yang sama.\nKegagalan notifikasi tidak memengaruhi hasil persetujuan yang telah disimpan.',
          },
          email: {
            label: 'Email',
            text: 'Tambahkan email ke notifikasi persetujuan pesanan yang sudah ada, menggunakan saluran email yang telah dikonfigurasi di aplikasi.\n\nSetelah pesanan disetujui atau ditolak, kirim hasilnya ke email akun pemohon.\nSertakan nomor pesanan di subjek serta nama pesanan dan hasilnya di isi email.\nPertahankan pesan dalam aplikasi yang sudah ada. Jika pemohon tidak memiliki alamat email, kirim hanya pesan dalam aplikasi.\nKegagalan email tidak boleh memengaruhi hasil persetujuan atau pesan dalam aplikasi.',
          },
        },
      },
      mail: {
        title: 'Email',
        description:
          'Hubungkan kotak surat pribadi, lalu baca, balas, dan kirim email bisnis.',
        prompts: {
          providers: {
            label: 'Penyedia email',
            text: 'Konfigurasikan mailbox.org untuk aplikasi di mail.providers pada konfigurasi server:\n- Server masuk IMAP: imap.mailbox.org, port 993, SSL/TLS.\n- Server keluar SMTP: smtp.mailbox.org, port 465, SSL/TLS.\nPengguna memasukkan alamat email, nama pengguna, dan kata sandi mereka sendiri di halaman akun kotak surat dan memilih tanggal mulai sinkronisasi pertama; jangan pernah menulis kata sandi kotak surat ke konfigurasi atau kode sumber.',
          },
          mailCenter: {
            label: 'Pusat email',
            text: 'Email sudah tersedia di aplikasi ini; gunakan kembali alih-alih membangunnya lagi atau memasang plugin lain.\nTambahkan halaman Pusat email dan Akun kotak surat ke navigasi, menggunakan halaman ruang kerja email dan akun kotak surat yang disediakan kapabilitas email.\nPengguna dapat menghubungkan kotak surat mereka sendiri, menyinkronkan pesan masuk, membaca pesan dan lampiran, serta membalas dengan mempertahankan subjek asli dan konteks percakapan, dan membalas ke pengirim asli.\nSetiap pengguna bekerja dengan kotak surat yang mereka hubungkan sendiri.',
          },
          correspondence: {
            label: 'Email pelanggan',
            text: 'Tambahkan bagian korespondensi ke detail pelanggan, dengan menggunakan kembali komponen baca dan tulis email bawaan aplikasi.\nTampilkan pesan yang pengirim atau penerimanya cocok dengan alamat email kontak pelanggan saat ini. Tenaga penjualan dapat membaca pesan, melihat lampiran, dan membalas menggunakan kotak surat yang mereka hubungkan sendiri.',
          },
        },
      },
      file: {
        title: 'File',
        description:
          'Unggah file, lampirkan ke data, dan pratinjau atau unduh.',
        prompts: {
          attachments: {
            label: 'Lampiran',
            text: 'Tambahkan lampiran pembelian ke aplikasi manajemen pesanan saya yang sudah ada.\n\nTambahkan area lampiran ke detail pesanan. Setiap pesanan dapat memiliki beberapa file, termasuk PDF, gambar, dan DOCX.\nTampilkan nama file dan ukurannya, dengan tindakan untuk mempratinjau, mengunduh, dan menghapus lampiran.\nSetelah mengunggah, izinkan pengguna menyimpan lampiran ke pesanan saat ini. Pastikan lampiran tetap tersedia saat pesanan dibuka kembali.\nSiapa pun yang memiliki akses ke pesanan dapat melihat dan mengunduh lampirannya. Pemohon dan peninjau dapat menambahkan atau menghapus lampiran.\nMenghapus lampiran hanya melepas tautannya dari pesanan saat ini; file tetap disimpan.',
          },
          avatar: {
            label: 'Avatar',
            text: 'Tambahkan avatar untuk setiap karyawan, dengan satu gambar per karyawan.\nDukung pengunggahan dan penggantian avatar, dan tampilkan di daftar dan detail karyawan.\nGunakan avatar baru setelah diganti dan pastikan tetap terlihat setelah halaman dimuat ulang.',
          },
        },
      },
      i18n: {
        title: 'Bahasa',
        description:
          'Ganti bahasa antarmuka, tambahkan bahasa, dan atur bahasa bawaan.',
        prompts: {
          addLanguage: {
            label: 'Tambah bahasa',
            text: 'Tambahkan bahasa Spanyol ke aplikasi saya. Terjemahkan antarmuka dan pesan server, dan tambahkan bahasa Spanyol ke menu bahasa.',
          },
          defaultLanguage: {
            label: 'Bahasa bawaan',
            text: 'Jadikan bahasa Tionghoa Sederhana sebagai bahasa bawaan aplikasi bagi orang yang belum memilih bahasa. Tetap sediakan bahasa Inggris di menu bahasa.',
          },
        },
      },
      theme: {
        title: 'Tema',
        description:
          'Sesuaikan warna, font, dan kerapatan, serta beralih antara terang dan gelap.',
        prompts: {
          changeTheme: {
            label: 'Ubah tema',
            text: 'Perbarui tema Ringkas: gunakan biru sebagai warna utama dan sedikit perbesar radius sudut. Pertahankan font, ukuran teks, dan jarak ringkas yang sekarang.',
          },
          newTheme: {
            label: 'Tema baru',
            text: 'Buat tema Hutan dengan hijau sebagai warna utama, latar belakang lembut, sudut yang cukup membulat, dan bayangan halus.',
          },
        },
      },
    },
  },
  appearance: {
    title: 'Tampilan',
    mode: 'Mode warna',
    preset: 'Tema',
    light: 'Terang',
    dark: 'Gelap',
    system: 'Sistem',
    themes: {
      default: 'Lega',
      compact: 'Ringkas',
    },
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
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
    filtersApplied: 'Filter · {{count}}',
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
};

export default system;
