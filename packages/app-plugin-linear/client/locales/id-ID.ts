import type { LinearResource } from './en-US.js';

const idID: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Issue Linear yang dapat diikuti oleh catatan: judul, deskripsi, dan status masing-masing dibaca dari Linear.',
  },
  capabilities: {
    issues: 'Mengikuti issue dan membuat issue baru di tim.',
  },
  setup: {
    token:
      'Buat API key pribadi di Linear pada Settings › Account › Security & access:',
    settingsPage: 'Pengaturan keamanan Linear',
    webhook:
      'Di Linear, pada Settings › API › Webhooks, tambahkan webhook ke alamat aplikasi ini diikuti {{endpoint}}, untuk event Issue.',
    secret:
      'Salin signing secret yang ditampilkan Linear untuk webhook tersebut. Webhook bersifat opsional: tanpanya, issue dibaca ulang setiap beberapa menit.',
    endpointLater: 'alamat yang ditampilkan setelah disimpan',
    save: 'Masukkan API key dan signing secret di sini lalu simpan; Uji memeriksa key ke Linear.',
  },
  form: {
    webhook:
      'Dengan webhook, perubahan issue tiba dalam hitungan detik; tanpanya, yang tertaut dibaca ulang setiap beberapa menit.',
    token: 'API key',
    tokenHint: 'Disimpan terenkripsi; tidak akan pernah ditampilkan lagi.',
    webhookSecret: 'Signing secret webhook',
    webhookSecretHint:
      'Secret yang dibuat Linear untuk webhook dan digunakan untuk menandatangani setiap pengiriman.',
  },
};

export default idID;
