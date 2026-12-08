import type { FeishuResource } from './en-US.js';

const ruRU: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: 'Бот',
    description:
      'Бот приложения Feishu или Lark: пользователи упоминают его в группе или открывают тему в группе с темами и общаются в ветке.',
    groups_one: '{{count}} группа',
    groups_few: '{{count}} группы',
    groups_many: '{{count}} групп',
    groups_other: '{{count}} группы',
  },
  capabilities: {
    messaging:
      'Получать сообщения в группах с упоминанием бота и отвечать в их ветке.',
    notifications: 'Публиковать карточки уведомлений в группах, где есть бот.',
  },
  setup: {
    create:
      'Создайте пользовательское приложение в консоли разработчика и добавьте возможность бота:',
    console: 'консоль разработчика',
    permissions:
      'В разделе разрешений добавьте im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource и im:message:readonly.',
    credentials:
      'На странице учётных данных и основной информации скопируйте App ID и App Secret.',
    events:
      'В разделе событий и обратных вызовов выберите получение событий через постоянное соединение и добавьте im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1 и im.chat.updated_v1, затем опубликуйте версию.',
    save: 'Введите App ID и App Secret здесь и сохраните; при сохранении они проверяются в Feishu.',
  },
  form: {
    domain: 'Редакция',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark (международная)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: 'Хранится в зашифрованном виде и больше не показывается.',
    longConnectionHint:
      'События поступают через постоянное соединение, которое открывает этот сервер, поэтому публичный адрес не нужен.',
    groups: 'Группы',
    groupsNone:
      'Пока ни в одной группе. Добавьте бота в настройках группы, в разделе «Боты», затем сохраните или проверьте подключение.',
    groupsHint:
      'Обновляется при сохранении или проверке подключения. Добавьте бота в группу в её настройках, в разделе «Боты».',
  },
};

export default ruRU;
