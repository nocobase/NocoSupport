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
    api: 'Di konsol admin WeCom, buka Manajemen Aplikasi → Layanan Pelanggan WeChat, pilih API, pilih aplikasi internal untuk memanggilnya, dan tautkan akun yang akan dihubungkan.',
    console: 'konsol admin WeCom',
    corpId: 'Salin Corp ID di bagian bawah Perusahaan Saya → Info Perusahaan.',
    secret:
      'Buka aplikasi di Manajemen Aplikasi → Internal dan salin Secret-nya. Visibilitasnya harus mencakup rekan yang melayani pelanggan.',
    callback:
      'Di Terima pesan → Pengaturan penerimaan API aplikasi, buat Token dan EncodingAESKey, masukkan di sini, dan atur URL di bawah.',
    ip: 'Tambahkan IP publik server ini ke IP tepercaya aplikasi, atau panggilan gagal dengan 60020.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: 'Secret aplikasi',
    secretHint: 'Disimpan terenkripsi; tidak pernah ditampilkan lagi.',
    callbackToken: 'Token callback',
    encodingAesKey: 'EncodingAESKey',
    callbackHint:
      'Sama seperti pengaturan penerimaan API aplikasi; disimpan terenkripsi.',
    callbackUrl: 'URL callback',
    callbackUrlHint:
      'Setelah disimpan, WeCom mengirim POST ke /api/connections/{ID koneksi}/webhook. WeCom juga memeriksa alamat dengan permintaan GET yang tidak dijawab alamat ini: aplikasi yang menghubungkan WeCom memberi WeCom alamat sendiri yang menjawabnya.',
  },
};

export default idID;
