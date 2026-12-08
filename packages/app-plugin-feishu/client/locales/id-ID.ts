import type { FeishuResource } from './en-US.js';

const idID: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Bot',
    description:
      'Bot aplikasi Feishu atau Lark: pengguna menyebutnya di grup, atau membuka topik di grup topik, lalu berbicara di utasnya.',
    groups_one: '{{count}} grup',
    groups_other: '{{count}} grup',
  },
  capabilities: {
    messaging:
      'Menerima pesan grup yang menyebut bot, dan membalas di utasnya.',
    notifications: 'Mengirim kartu notifikasi ke grup tempat bot berada.',
  },
  setup: {
    create:
      'Buat aplikasi kustom di konsol pengembang dan tambahkan kemampuan bot:',
    console: 'konsol pengembang',
    permissions:
      'Di Izin, tambahkan im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource, dan im:message:readonly.',
    credentials: 'Di Kredensial & Info Dasar, salin App ID dan App Secret.',
    events:
      'Di Peristiwa & Callback, terima peristiwa melalui koneksi panjang dan tambahkan im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1, dan im.chat.updated_v1; lalu terbitkan versi.',
    save: 'Masukkan App ID dan App Secret di sini lalu simpan; saat disimpan, keduanya diperiksa ke Feishu.',
  },
  form: {
    domain: 'Edisi',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (internasional)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Disimpan terenkripsi; tidak akan ditampilkan lagi.',
    longConnectionHint:
      'Peristiwa datang melalui koneksi panjang yang dibuka server ini, jadi tidak perlu alamat publik.',
    groups: 'Grup',
    groupsNone:
      'Belum ada di grup mana pun. Tambahkan bot di pengaturan grup, bagian Bot, lalu simpan atau uji koneksi.',
    groupsHint:
      'Diperbarui saat koneksi disimpan atau diuji. Tambahkan bot ke grup di pengaturan grup, bagian Bot.',
  },
};

export default idID;
