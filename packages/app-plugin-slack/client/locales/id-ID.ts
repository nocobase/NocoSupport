import type { SlackResource } from './en-US.js';

const idID: SlackResource = {
  messaging: {
    thread: 'Utas',
  },
  connection: {
    title: 'Slack',
    account: 'Bot',
    description:
      'Aplikasi Slack dalam Socket Mode: pengguna menyebut bot di kanal dan berbincang di utas pesannya.',
  },
  capabilities: {
    messaging: 'Menerima pesan yang menyebut bot, dan membalas di utasnya.',
  },
  setup: {
    create: 'Buat aplikasi dari manifest, tempelkan yang ini:',
    apps: 'Aplikasi Slack',
    appToken:
      'Di Basic Information, buat token tingkat aplikasi dengan cakupan connections:write (diawali xapp-).',
    install:
      'Pasang aplikasi ke workspace dan salin Bot User OAuth Token (diawali xoxb-).',
    save: 'Masukkan kedua token di sini dan simpan; saat disimpan, keduanya diperiksa ke Slack.',
    invite: 'Undang bot ke setiap kanal tempat bot harus bekerja.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint:
      'Bot User OAuth Token, xoxb-. Disimpan terenkripsi; tidak ditampilkan lagi.',
    appToken: 'Token tingkat aplikasi',
    appTokenHint:
      'Dengan connections:write, xapp-. Disimpan terenkripsi; tidak ditampilkan lagi.',
    channels: 'Kanal',
    channelsNone:
      'Belum ada di kanal mana pun. Undang bot dengan mengetik /invite dan namanya di kanal, lalu simpan atau uji koneksi.',
    channelsHint:
      'Diperbarui saat koneksi disimpan atau diuji. Undang bot ke kanal dengan mengetik /invite dan namanya.',
  },
};

export default idID;
