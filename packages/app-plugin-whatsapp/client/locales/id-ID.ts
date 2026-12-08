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
      'Buat aplikasi jenis Business di dasbor pengembang Meta dan tambahkan WhatsApp.',
    portal: 'Dasbor pengembang Meta',
    number:
      'Di WhatsApp › API Setup, salin ID nomor telepon (bukan nomor teleponnya sendiri) dan ID akun WhatsApp Business; tanpa ID akun, tidak ada templat pesan yang disalin.',
    token:
      'Buat pengguna sistem dengan token akses permanen yang boleh mengelola akun dan mengirim pesan.',
    secret:
      'Di Pengaturan aplikasi › Dasar, salin rahasia aplikasi: ini membuktikan setiap kiriman webhook berasal dari Meta.',
    webhook:
      'Buat token verifikasi, lalu langgankan webhook ke messages di alamat callback yang diberikan aplikasi Anda, dengan token itu.',
  },
  form: {
    phoneNumberId: 'ID nomor telepon',
    wabaId: 'ID akun WhatsApp Business',
    accessToken: 'Token akses',
    appSecret: 'Rahasia aplikasi',
    verifyToken: 'Token verifikasi',
    number: 'Nomor',
  },
};

export default idID;
