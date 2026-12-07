import type { MessagingResource } from './en-US.js';

const idID: MessagingResource = {
  chats: {
    title: 'Obrolan',
    description:
      'Obrolan grup dan saluran tempat bot menerima pesan. Pesan yang gagal diproses dan balasan yang tidak terkirim dapat dicoba lagi.',
    empty:
      'Belum ada obrolan. Obrolan muncul di sini setelah bot menerima pesan di dalamnya.',
    loadFailed: 'Obrolan tidak dapat dimuat.',
    reload: 'Muat ulang',
    messages: 'Pesan',
    threads: 'Utas',
    waiting: 'Menunggu',
    failed: 'Gagal diproses',
    failedReplies: 'Balasan gagal',
    retry: 'Coba lagi',
    retried: 'Dikembalikan untuk diproses: {{count}}',
    retryFailed: 'Obrolan tidak dapat dicoba lagi.',
  },
};

export default idID;
