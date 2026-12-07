import type { WhatsappResource } from './en-US.js';

const idID: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Nomor WhatsApp Business di Cloud API Meta: pengguna mengirim pesan ke nomor ini dan menerima jawaban di nomor yang sama.',
    account: 'Nomor',
  },
  capabilities: {
    messaging:
      'Menerima pesan yang dikirim ke nomor ini, dan membalas darinya.',
  },
  setup: {
    create:
      'Buat aplikasi jenis Business di dasbor pengembang Meta dan tambahkan WhatsApp:',
    portal: 'Dasbor pengembang Meta',
    number:
      'Di WhatsApp › API Setup, salin ID nomor telepon dan ID akun WhatsApp Business.',
    token:
      'Buat pengguna sistem dengan token akses permanen yang boleh mengelola akun dan mengirim pesan.',
    secret:
      'Di Pengaturan aplikasi › Dasar, salin rahasia aplikasi: ini membuktikan setiap kiriman webhook berasal dari Meta.',
    webhook:
      'Buat token verifikasi, lalu langgankan webhook ke messages di alamat callback yang diberikan aplikasi Anda, dengan token itu.',
  },
  form: {
    phoneNumberId: 'ID nomor telepon',
    phoneNumberIdHint: 'ID nomor di Meta, bukan nomor teleponnya sendiri.',
    wabaId: 'ID akun WhatsApp Business',
    wabaIdHint:
      'Akun tempat templat pesan dibaca; tanpanya tidak ada templat yang disalin.',
    accessToken: 'Token akses',
    accessTokenHint:
      'Token permanen pengguna sistem. Disimpan terenkripsi dan tidak ditampilkan lagi.',
    appSecret: 'Rahasia aplikasi',
    appSecretHint:
      'Memeriksa tanda tangan setiap kiriman webhook. Disimpan terenkripsi dan tidak ditampilkan lagi.',
    verifyToken: 'Token verifikasi',
    verifyTokenHint:
      'Yang harus ditunjukkan Meta saat memeriksa alamat webhook. Disimpan terenkripsi.',
    number: 'Nomor',
    numberHint: 'Seperti yang dinamai Meta pada pengujian terakhir.',
  },
};

export default idID;
