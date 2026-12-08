import type { WechatResource } from './en-US.js';

const idID: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'Layanan pelanggan WeChat melalui aplikasi internal WeCom: pelanggan menulis ke akun Anda di WeChat.',
    account: 'Organisasi',
    accounts_one: '{{count}} akun layanan pelanggan',
    accounts_other: '{{count}} akun layanan pelanggan',
  },
  capabilities: {
    messaging:
      'Menerima pesan pelanggan ke akun Anda di WeChat, dan membalasnya.',
  },
  setup: {
    api: 'Di konsol admin WeCom, buka Manajemen Aplikasi → Layanan Pelanggan WeChat → API, pilih aplikasi internal yang boleh memanggilnya, lalu serahkan akun layanan pelanggan yang akan dihubungkan kepadanya.',
    console: 'konsol admin WeCom',
    corpId: 'Salin Corp ID di bagian bawah Perusahaan Saya → Info Perusahaan.',
    secret:
      'Buka aplikasi di Manajemen Aplikasi → Internal dan salin Secret-nya. Visibilitasnya harus mencakup rekan yang melayani pelanggan.',
    callback:
      'Opsional: di Terima pesan → Pengaturan penerimaan API aplikasi, buat Token dan EncodingAESKey, lalu masukkan di sini.',
    url: 'Untuk URL, berikan alamat yang disediakan aplikasi Anda untuk WeCom: WeCom memeriksa URL dengan permintaan GET yang tidak dijawab alamat webhook di bawah.',
    ip: 'Tambahkan IP publik server ini ke IP tepercaya aplikasi, atau panggilan gagal dengan 60020.',
  },
  form: {
    webhook:
      'Dengan ini, pesan baru pelanggan masuk dalam hitungan detik; tanpanya, pesan diambil setiap 10 menit.',
    corpId: 'Corp ID',
    appSecret: 'Secret aplikasi',
    callbackToken: 'Token callback',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default idID;
