import type { DiscordResource } from './en-US.js';

const idID: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Bot Discord: pelanggan menyebut bot di sebuah kanal dan berbincang di utas yang dibukanya.',
  },
  setup: {
    create: 'Buat aplikasi di portal pengembang Discord:',
    portal: 'portal pengembang Discord',
    token: 'Di halaman Bot, pilih Reset Token dan salin token bot.',
    intent:
      'Di halaman yang sama, aktifkan Message Content Intent di Privileged Gateway Intents; tanpanya bot tidak membaca isi pesan.',
    save: 'Masukkan token di sini lalu simpan; Uji memeriksanya ke Discord.',
    invite:
      'Setelah disimpan dan diuji, buka tautan undangan di bawah untuk menambahkan bot ke server.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint: 'Disimpan terenkripsi dan tidak ditampilkan lagi.',
    staffRoles: 'Peran rekan kerja Anda',
    staffRolesHint:
      'ID peran, dipisahkan koma. Siapa pun yang memiliki salah satu peran ini dihitung sebagai orang Anda sendiri; jika kosong, semua orang dihitung sebagai pelanggan. Untuk menyalin ID, aktifkan Mode Pengembang di Discord lalu klik kanan peran tersebut.',
    staffRolesInvalid: 'ID peran terdiri dari 17 hingga 20 digit',
    invite: 'Tautan undangan',
    inviteHint:
      'Menambahkan bot ke server dengan izin yang dibutuhkan. Bot bisa berada di banyak server.',
  },
};

export default idID;
