import type { DiscordResource } from './en-US.js';

const idID: DiscordResource = {
  messaging: {
    thread: 'Thread',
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
    url: 'URL webhook',
    setup: {
      open: 'Di Discord, buka Edit Kanal › Integrasi › Webhook pada kanal itu.',
      create: 'Pilih Webhook Baru, lalu Salin URL Webhook.',
      save: 'Tempel di sini lalu simpan; saat disimpan, URL diperiksa ke Discord.',
    },
  },
  setup: {
    create: "Buat aplikasi di portal pengembang Discord; di halaman Bot-nya, pilih Reset Token lalu salin token.",
    portal: "portal pengembang Discord",
    intent: "Di halaman yang sama, aktifkan Message Content Intent; tanpanya bot tidak bisa membaca pesan.",
    save: "Masukkan token di bawah lalu simpan; saat disimpan, token diperiksa ke Discord.",
    invite: "Tambahkan bot ke server dengan tautan undangan di bawah.",
    notifications: "Jika bot sudah ada di server, izinkan bot Mengirim Pesan dan Menyematkan Tautan di kanal tempat ia memposting notifikasi.",
  },
  form: {
    botToken: 'Token bot',
    botTokenHint: 'Disimpan terenkripsi dan tidak ditampilkan lagi.',
    staffRoles: 'Peran anggota internal',
    staffRolesHint: "ID peran, dipisahkan koma. Orang dengan salah satu peran ini dihitung sebagai anggota internal; jika kosong, semua orang dihitung sebagai pihak luar. Untuk menyalin ID peran, aktifkan Mode Pengembang di pengaturan Discord, lalu klik kanan perannya.",
    staffRolesInvalid: 'ID peran terdiri dari 17 hingga 20 digit',
    servers: 'Server',
    serversNone:
      'Belum ada di server mana pun. Tambahkan bot dengan tautan undangan di bawah.',
    serversHint:
      'Diperbarui saat koneksi disimpan atau diuji. Tambahkan bot ke server dengan tautan undangan; izin yang diperlukan sudah dipilih.',
    invite: 'Tautan undangan',
    inviteHint:
      'Tambahkan bot ke server dengan tautan ini; izin yang diperlukan sudah dipilih. Bot dapat bergabung ke banyak server.',
  },
};

export default idID;
