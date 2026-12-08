import type { WhatsappResource } from './en-US.js';

const ruRU: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Номер WhatsApp Business в Cloud API от Meta: пользователи пишут на него и получают ответы с того же номера.',
    account: 'Номер',
  },
  capabilities: {
    messaging: 'Получать сообщения, отправленные на номер, и отвечать с него.',
  },
  setup: {
    create:
      'Создайте бизнес-приложение в панели разработчика Meta и добавьте в него WhatsApp:',
    portal: 'Панель разработчика Meta',
    number:
      'В разделе WhatsApp › API Setup скопируйте ID номера телефона (а не сам номер) и ID аккаунта WhatsApp Business; без ID аккаунта шаблоны сообщений не копируются.',
    token:
      'Создайте системного пользователя с постоянным токеном доступа, которому разрешено управлять аккаунтом и отправлять с него сообщения.',
    secret:
      'В разделе «Настройки приложения › Основное» скопируйте секрет приложения: он подтверждает, что каждая доставка вебхука пришла от Meta.',
    webhook:
      'Придумайте токен проверки, затем подпишите вебхук на messages по адресу обратного вызова, который даёт ваше приложение, с этим токеном.',
  },
  form: {
    phoneNumberId: 'ID номера телефона',
    wabaId: 'ID аккаунта WhatsApp Business',
    accessToken: 'Токен доступа',
    appSecret: 'Секрет приложения',
    verifyToken: 'Токен проверки',
    number: 'Номер',
  },
};

export default ruRU;
