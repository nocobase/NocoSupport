import type { SlackResource } from './en-US.js';

const idID: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Aplikasi Slack dalam Socket Mode: pelanggan menyebut bot di kanal dan berbincang di utas pesannya.',
  },
  setup: {
    create: 'Buat aplikasi dari manifest, tempelkan yang ini:',
    apps: 'Aplikasi Slack',
    appToken:
      'Di Basic Information, buat token tingkat aplikasi dengan cakupan connections:write (diawali xapp-).',
    install:
      'Pasang aplikasi ke workspace dan salin Bot User OAuth Token (diawali xoxb-).',
    save: 'Masukkan kedua token di sini dan simpan; Uji memeriksanya ke Slack.',
    invite: 'Undang bot ke setiap kanal tempat pelanggan menghubungi Anda.',
  },
  form: {
    botToken: 'Token bot',
    botTokenHint:
      'Bot User OAuth Token, xoxb-. Disimpan terenkripsi; tidak ditampilkan lagi.',
    appToken: 'Token tingkat aplikasi',
    appTokenHint:
      'Dengan connections:write, xapp-. Disimpan terenkripsi; tidak ditampilkan lagi.',
    workspace: 'Workspace: {{name}}',
  },
};

export default idID;
