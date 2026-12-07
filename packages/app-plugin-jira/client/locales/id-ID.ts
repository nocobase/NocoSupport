import type { JiraResource } from './en-US.js';

const idID: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Item kerja Jira Cloud yang dapat diikuti oleh catatan: ringkasan, deskripsi, dan status masing-masing dibaca dari Jira.',
  },
  capabilities: {
    issues: 'Mengikuti item kerja dan membuat item kerja baru di proyek.',
  },
  setup: {
    token:
      'Masuk ke Atlassian sebagai akun yang diwakili koneksi ini dan buat API token:',
    tokensPage: 'API token Atlassian',
    webhook:
      'Di Jira, pada Settings › System › WebHooks, buat webhook ke alamat aplikasi ini diikuti {{endpoint}}, dengan secret yang dibuat di bawah pada Secret webhook.',
    events:
      'Centang event Issue created, updated, dan deleted. Webhook bersifat opsional: tanpanya, item kerja dibaca ulang setiap beberapa menit.',
    endpointLater: 'alamat yang ditampilkan setelah disimpan',
    save: 'Masukkan situs, email akun, token, dan secret yang sama di sini lalu simpan; Uji masuk ke Jira.',
  },
  form: {
    webhook:
      'Dengan webhook, perubahan item kerja tiba dalam hitungan detik; tanpanya, yang tertaut dibaca ulang setiap beberapa menit.',
    site: 'Situs',
    siteHint: 'Situs Jira Cloud Anda, misalnya acme.atlassian.net.',
    email: 'Email akun',
    emailHint: 'Email akun pemilik API token.',
    token: 'API token',
    tokenHint: 'Disimpan terenkripsi; tidak akan pernah ditampilkan lagi.',
    webhookSecret: 'Secret webhook',
    webhookSecretHint:
      'Secret yang digunakan Jira untuk menandatangani setiap pengiriman, sama di kedua tempat: buat di sini lalu salin ke Jira.',
  },
};

export default idID;
