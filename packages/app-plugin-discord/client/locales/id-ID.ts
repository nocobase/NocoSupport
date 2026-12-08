import type { DiscordResource } from './en-US.js';

const idID: DiscordResource = {
  messaging: {
    thread: 'Thread',
  },
  family: {
    title: 'Discord',
  },
  connection: {
    title: 'Bot Discord',
    account: 'Bot',
    description:
      'Bot Discord: pengguna menyebut bot di sebuah kanal dan berbincang di utas yang dibukanya.',
    servers_one: '{{count}} server',
    servers_other: '{{count}} server',
  },
  capabilities: {
    messaging: 'Menerima pesan yang menyebut bot, dan membalas di utasnya.',
    notifications: 'Mengirim notifikasi ke kanal server.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description: 'Webhook kanal Discord: notifikasi diposting di kanal itu.',
    capability: 'Mengirim notifikasi ke kanal webhook.',
    url: 'URL webhook',
    setup: {
      open: 'Di Discord, buka Edit Kanal › Integrasi › Webhook pada kanal itu.',
      create: 'Pilih Webhook Baru, lalu Salin URL Webhook.',
      save: 'Tempel di sini lalu simpan; saat disimpan, URL diperiksa ke Discord.',
    },
  },
  setup: {
    create:
      'Buat aplikasi di portal pengembang Discord; di halaman Bot-nya, pilih Reset Token lalu salin token.',
    portal: 'portal pengembang Discord',
    intent:
      'Di halaman yang sama, aktifkan Message Content Intent; tanpanya bot tidak bisa membaca pesan.',
    roles:
      'Opsional: aktifkan Mode Pengembang di pengaturan Discord, klik kanan peran untuk menyalin ID-nya lalu isi di bawah, dipisahkan koma; orang dengan salah satu peran ini dihitung sebagai anggota internal.',
    save: 'Masukkan token di bawah lalu simpan; saat disimpan, token diperiksa ke Discord.',
    invite:
      'Tambahkan bot ke satu atau beberapa server dengan tautan undangan di bawah; izin yang diperlukan sudah dipilih.',
    notifications:
      'Jika bot sudah ada di server, izinkan bot Mengirim Pesan dan Menyematkan Tautan di kanal tempat ia memposting notifikasi.',
  },
  form: {
    botToken: 'Token bot',
    staffRoles: 'ID peran anggota internal',
    staffRolesInvalid: 'ID peran terdiri dari 17 hingga 20 digit',
    servers: 'Server',
    serversNone:
      'Belum ada di server mana pun. Tambahkan bot dengan tautan undangan di bawah.',
    invite: 'Tautan undangan',
  },
};

export default idID;
