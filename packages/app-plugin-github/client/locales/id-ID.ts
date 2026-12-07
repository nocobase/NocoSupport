import type { GithubResource } from './en-US.js';

const idID: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Akun GitHub yang terhubung melalui token, beserta repositori yang dapat dijangkaunya.',
    repositories_one: '{{count}} repositori',
    repositories_other: '{{count}} repositori',
  },
  capabilities: {
    issues:
      'Mengikuti issue beserta komentarnya dan membuat issue baru di repositori.',
    pullRequests: 'Mengikuti pull request beserta komentarnya.',
    code: 'Membaca kode, berkas, commit, dan rilis repositori, misalnya untuk agen.',
  },
  setup: {
    token:
      'Di {{page}}, buat personal access token fine-grained untuk repositori yang diperlukan, dengan {{permissions}}, lalu masukkan di bawah pada Token.',
    tokensPage: 'Pengaturan token GitHub',
    webhook:
      'Opsional: di Settings › Webhooks setiap repositori, tambahkan webhook ke alamat aplikasi ini diikuti {{endpoint}}, dengan tipe konten application/json dan secret yang dibuat di bawah pada Secret webhook; pilih “Let me select individual events” lalu centang {{events}}.',
    endpointLater: 'alamat yang ditampilkan setelah disimpan',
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
      'Dengan webhook, perubahan dan komentar issue dan pull request tiba dalam hitungan detik; tanpanya, yang tertaut dibaca ulang setiap beberapa menit.',
    token: 'Token',
    webhookSecret: 'Secret webhook',
    repositories: 'Repositori',
    repositoriesNone:
      'Token belum menjangkau repositori mana pun. Pilih repositori di pengaturan token, lalu simpan atau uji koneksi.',
    repositoriesHint:
      'Repositori yang dijangkau token, paling banyak 100; diperbarui saat koneksi disimpan atau diuji.',
  },
};

export default idID;
