import type { StudioResource } from './en-US.js';

const idID: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'Issue NocoBase Studio yang dapat diikuti oleh catatan: judul, deskripsi, dan status setiap issue dibaca dari Studio setiap beberapa menit, karena Studio tidak mengirim webhook.',
  },
  capabilities: {
    issues: 'Mengikuti issue dan membuat issue baru di proyek.',
  },
  setup: {
    key: 'Di Studio, buat kunci API di Settings › API keys. Kunci milik seseorang membuka issue atas nama orang tersebut; kunci organisasi memerlukan pemilik default di bawah.',
    server:
      'Masukkan alamat server Studio beserta jalur aplikasinya, misalnya studio.example.com/main.',
    owner:
      'Opsional: masukkan ID pengguna Studio yang memiliki issue baru jika orang yang dituju tidak memiliki akun Studio dengan email yang sama; jika kosong, issue dimiliki oleh pemilik kunci.',
    save: 'Simpan; Uji menanyakan ke server milik siapa kunci tersebut.',
  },
  form: {
    server: 'Alamat server',
    serverInvalid: 'Tulis alamat server, misalnya studio.example.com/main.',
    token: 'Kunci API',
    defaultOwner: 'Pemilik default',
  },
};

export default idID;
