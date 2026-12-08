import type { TeamsResource } from './en-US.js';

const idID: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Azure Bot di Microsoft Teams: pengguna menyebutnya di sebuah kanal dan berbincang di utas pesan itu.',
    account: 'Bot',
    tenant: 'penyewa {{id}}',
  },
  capabilities: {
    messaging:
      'Menerima pesan kanal yang menyebut bot, dan membalas di utasnya.',
  },
  setup: {
    create: 'Buat Azure Bot penyewa tunggal di portal Azure:',
    portal: 'Portal Azure',
    ids: 'Di halaman Configuration, salin Microsoft App ID dan App Tenant ID; anggota penyewa itu yang bukan tamu dihitung sebagai orang Anda sendiri.',
    secret: 'Di Manage Password, tambahkan client secret dan salin nilainya.',
    channel: 'Di halaman Channels, tambahkan Microsoft Teams.',
    endpoint:
      'Setelah disimpan, atur messaging endpoint ke alamat aplikasi ini diikuti {{endpoint}}.',
    endpointLater: 'alamat yang ditampilkan setelah disimpan',
    save: 'Masukkan di sini lalu simpan; Uji akan memasukkan bot ke Microsoft. Centang multi-penyewa hanya untuk bot yang dibuat seperti itu sebelum Agustus 2025.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: 'ID penyewa',
    guidInvalid:
      'Ini adalah GUID, misalnya 00000000-0000-0000-0000-000000000000',
    appSecret: 'Client secret',
    multiTenant: 'Bot ini dibuat sebagai multi-penyewa',
  },
};

export default idID;
