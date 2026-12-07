import type { DiscordResource } from './en-US.js';

const idID: DiscordResource = {
  messaging: {
    thread: 'Thread',
  },
  connection: {
    title: 'Discord',
    account: 'Bot',
    description:
      'Bot Discord: pengguna menyebut bot di sebuah kanal dan berbincang di utas yang dibukanya.',
  },
  setup: {
    create: 'Buat aplikasi di portal pengembang Discord:',
    portal: 'portal pengembang Discord',
    token: 'Di halaman Bot, pilih Reset Token dan salin token bot.',
    intent:
      'Di halaman yang sama, aktifkan Message Content Intent di Privileged Gateway Intents; tanpanya bot tidak membaca isi pesan.',
    save: 'Masukkan token di sini lalu simpan; saat disimpan, token diperiksa ke Discord.',
    invite:
      'Setelah lolos, gunakan tautan undangan di bawah untuk menambahkan bot ke server.',
    roleId:
      'Untuk peran anggota internal, aktifkan Mode Pengembang di pengaturan Discord, lalu klik kanan peran untuk menyalin ID-nya.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint: 'Disimpan terenkripsi dan tidak ditampilkan lagi.',
    staffRoles: 'Peran anggota internal',
    staffRolesHint:
      'ID peran, dipisahkan koma. Orang dengan salah satu peran ini dihitung sebagai anggota internal; jika kosong, semua orang dihitung sebagai pihak luar.',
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
