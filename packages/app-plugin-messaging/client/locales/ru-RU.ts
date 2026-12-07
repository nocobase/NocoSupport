import type { MessagingResource } from './en-US.js';

const ruRU: MessagingResource = {
  chats: {
    title: 'Чаты',
    description:
      'Групповые чаты и каналы, из которых бот получал сообщения. Сообщения, обработка которых не удалась, и неотправленные ответы можно повторить.',
    empty:
      'Чатов пока нет. Чат появится здесь, когда бот получит в нём сообщение.',
    loadFailed: 'Не удалось загрузить чаты.',
    reload: 'Перезагрузить',
    messages: 'Сообщения',
    threads: 'Ветки',
    waiting: 'Ожидают',
    failed: 'Ошибка обработки',
    failedReplies: 'Ошибка ответов',
    retry: 'Повторить',
    retried: 'Возвращено в обработку: {{count}}',
    retryFailed: 'Не удалось повторить чат.',
  },
};

export default ruRU;
