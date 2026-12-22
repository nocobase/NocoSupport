// The application's server-side wording in Indonesian.
import type { AppServerResource } from './en-US.js';

const idID: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Bersihkan tanda terima pengiriman',
      description:
        'Menghapus tanda terima kedaluwarsa yang mencegah pengiriman ganda.',
    },
    reminders: {
      title: 'Pengingat Support',
      description:
        'Setiap lima menit: memberi tahu satu kali penanggung jawab tiket tentang peringatan dan pelanggaran SLA, penanggung jawab tugas tentang tugas yang jatuh tempo dalam 24 jam, dan penanggung jawab perusahaan tentang layanan yang berakhir dalam 30 hari; mencoba lagi notifikasi kotak masuk yang gagal; serta memposting tiket yang melanggar SLA dan yang belum ditugaskan ke kanal obrolan dalam aturan notifikasi kanal.',
    },
    fileCleanup: {
      title: 'Pembersihan lampiran',
      description:
        'Setiap jam: menghapus unggahan yang tidak dilampirkan siapa pun dalam 24 jam, termasuk objek yang tersimpan.',
    },
    knowledgeSync: {
      title: 'Sinkronisasi dokumen eksternal',
      description:
        'Setiap jam: membaca ulang setiap sumber dokumen eksternal yang sudah tiba giliran harian atau mingguannya, dan menyimpan halamannya sebagai artikel bantuan.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Anda tidak dapat menghapus akun layanan saluran obrolan ini. Saluran tetap menyimpan akun setelah koneksi terputus agar dapat menggunakannya lagi saat terhubung kembali.',
  },
  mail: {
    providerUnavailable:
      'Layanan email yang dipilih belum dikonfigurasi atau dinonaktifkan.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Balasan pada {{label}} tidak sampai ke pelanggan',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Sebuah tugas kehilangan issue yang diikutinya',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent menyarankan Anda mengambil {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'Dokumen eksternal dari {{label}} tidak dapat disinkronkan',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'Grup {{label}} menunggu dikaitkan dengan perusahaan',
      body: 'Seseorang menyebut bot di sana. Setelah dikaitkan, pesan mereka menjadi tiket.',
    },
    agentRunFailed: {
      title: 'Agent tidak dapat menangani {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} menugaskan {{label}} kepada Anda',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} memberi Anda tugas',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} menyebut Anda dalam komentar tugas',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Pesan baru dari pelanggan di {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: pelanggan belum membalas selama {{days}} hari',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} menyelesaikan tugas “{{task}}” di {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: {{timer}} segera jatuh tempo',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: {{timer}} sudah lewat waktu',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} meminta Anda memutuskan {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} telah {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} mengomentari {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'disetujui', rejected: 'ditolak' },
    timers: {
      firstResponse: 'respons pertama',
      nextResponse: 'respons berikutnya',
      resolution: 'penyelesaian',
    },
    approvalItems: {
      refund: 'Pengembalian dana',
      discount: 'Diskon',
      extendService: 'Perpanjangan layanan',
      outOfScope: 'Pekerjaan di luar cakupan',
      other: 'Lainnya',
    },
    someone: 'Seseorang',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Tiket baru',
      ticketSlaBreached: 'SLA terlampaui',
      ticketUnassigned: 'Belum ditugaskan',
    },
    slaBreached: {
      content: '{{timer}} sudah lewat waktu (jatuh tempo {{dueAt}})',
    },
    unassigned: {
      content: 'Belum ada yang mengambilnya {{minutes}} menit setelah dibuat',
    },
    timers: {
      firstResponse: 'Respons pertama',
      nextResponse: 'Respons berikutnya',
      resolution: 'Penyelesaian',
    },
    owner: 'Penanggung jawab: {{name}}',
    open: 'Buka tiket',
    noOwner: 'Tanpa penanggung jawab',
    unknownOwner: 'Tidak diketahui',
    test: {
      open: 'Buka pengaturan',
      title: 'Notifikasi uji',
      content: {
        ticketCreated: 'Tiket baru akan diposting di sini.',
        ticketSlaBreached:
          'Tiket yang melewati batas waktu SLA akan diposting di sini.',
        ticketUnassigned:
          'Tiket yang belum diambil siapa pun {{minutes}} menit setelah dibuat akan diposting di sini.',
      },
    },
  },
};

export default idID;
