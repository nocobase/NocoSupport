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
      'В разделе WhatsApp › API Setup скопируйте ID номера телефона и ID аккаунта WhatsApp Business.',
    token:
      'Создайте системного пользователя с постоянным токеном доступа, которому разрешено управлять аккаунтом и отправлять с него сообщения.',
    secret:
      'В разделе «Настройки приложения › Основное» скопируйте секрет приложения: он подтверждает, что каждая доставка вебхука пришла от Meta.',
    webhook:
      'Придумайте токен проверки, затем подпишите вебхук на messages по адресу обратного вызова, который даёт ваше приложение, с этим токеном.',
  },
  form: {
    phoneNumberId: 'ID номера телефона',
    phoneNumberIdHint: 'ID номера в Meta, а не сам номер телефона.',
    wabaId: 'ID аккаунта WhatsApp Business',
    wabaIdHint:
      'Аккаунт, из которого читаются шаблоны сообщений; без него шаблоны не копируются.',
    accessToken: 'Токен доступа',
    accessTokenHint: 'Постоянный токен системного пользователя.',
    appSecret: 'Секрет приложения',
    appSecretHint: 'Проверяет подпись каждой доставки вебхука.',
    verifyToken: 'Токен проверки',
    verifyTokenHint:
      'Токен, который Meta должна предъявить при проверке адреса вебхука.',
    number: 'Номер',
    numberHint: 'Как Meta назвала его при последней проверке.',
  },
};

export default ruRU;
