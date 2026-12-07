import type { SlackResource } from './en-US.js';

const ruRU: SlackResource = {
  messaging: {
    thread: 'Ветки',
  },
  connection: {
    title: 'Slack',
    account: 'Бот',
    description:
      'Приложение Slack в режиме Socket Mode: пользователи упоминают бота в канале и общаются в ветке своего сообщения.',
  },
  capabilities: {
    messaging: 'Получать сообщения с упоминанием бота и отвечать в их ветке.',
  },
  setup: {
    create: 'Создайте приложение из манифеста, вставив этот:',
    apps: 'Приложения Slack',
    appToken:
      'В разделе Basic Information создайте токен уровня приложения с областью connections:write (начинается с xapp-).',
    install:
      'Установите приложение в рабочее пространство и скопируйте Bot User OAuth Token (начинается с xoxb-).',
    save: 'Введите оба токена здесь и сохраните; при сохранении они проверяются в Slack.',
    invite: 'Пригласите бота в каждый канал, в котором он должен работать.',
  },
  form: {
    botToken: 'Токен бота',
    botTokenHint:
      'Bot User OAuth Token, xoxb-. Хранится в зашифрованном виде и больше не показывается.',
    appToken: 'Токен уровня приложения',
    appTokenHint:
      'С областью connections:write, xapp-. Хранится в зашифрованном виде и больше не показывается.',
    channels: 'Каналы',
    channelsNone:
      'Пока ни в одном канале. Пригласите бота, введя в канале /invite и его имя, затем сохраните или проверьте подключение.',
    channelsHint:
      'Обновляется при сохранении или проверке подключения. Пригласите бота в канал, введя там /invite и его имя.',
  },
};

export default ruRU;
