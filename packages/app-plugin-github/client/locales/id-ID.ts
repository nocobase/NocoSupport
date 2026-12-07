import type { GithubResource } from './en-US.js';

const idID: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Akses sebuah akun GitHub melalui token: catatan dapat mengikuti issue dan pull request-nya, dan aplikasi dapat membaca kode, rilis, dan berkas repositorinya.',
  },
  capabilities: {
    issues:
      'Mengikuti issue beserta komentarnya dan membuat issue baru di repositori.',
    pullRequests: 'Mengikuti pull request beserta komentarnya.',
    code: 'Membaca kode, berkas, commit, dan rilis repositori, misalnya untuk agen.',
  },
  setup: {
    token:
      'Buat personal access token fine-grained untuk repositori yang diperlukan, dengan {{permissions}}:',
    tokensPage: 'Pengaturan token GitHub',
    webhook:
      'Di Settings › Webhooks setiap repositori, tambahkan webhook ke alamat aplikasi ini diikuti {{endpoint}}, dengan tipe konten application/json dan secret yang dibuat di bawah pada Secret webhook.',
    events:
      'Pilih “Let me select individual events” lalu centang {{events}}. Webhook bersifat opsional: tanpanya, yang tertaut dibaca ulang setiap beberapa menit.',
    endpointLater: 'alamat yang ditampilkan setelah disimpan',
    save: 'Masukkan token dan secret yang sama di sini lalu simpan; saat disimpan, token diperiksa ke GitHub.',
    saveToken:
      'Masukkan token di sini lalu simpan; saat disimpan, token dan izin yang dibutuhkan tiap fungsi diperiksa ke GitHub.',
    permissions: {
      issues: 'Issues baca dan tulis',
      pullRequests: 'Pull requests baca saja',
      code: 'Contents baca saja',
      metadata: 'Metadata baca saja',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'Dengan webhook, perubahan issue dan pull request tiba dalam hitungan detik; tanpanya, yang tertaut dibaca ulang setiap beberapa menit.',
    token: 'Token',
    tokenHint: 'Disimpan terenkripsi; tidak akan pernah ditampilkan lagi.',
    webhookSecret: 'Secret webhook',
    webhookSecretHint:
      'Secret yang digunakan GitHub untuk menandatangani setiap pengiriman, sama di kedua tempat: buat di sini lalu salin ke GitHub.',
    repositories: 'Repositori',
    repositoriesNone:
      'Token belum menjangkau repositori mana pun. Pilih repositori di pengaturan token, lalu simpan atau uji koneksi.',
    repositoriesHint:
      'Repositori yang dijangkau token, paling banyak 100; diperbarui saat koneksi disimpan atau diuji.',
  },
};

export default idID;
