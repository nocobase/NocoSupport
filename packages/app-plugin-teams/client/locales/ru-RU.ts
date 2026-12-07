import type { TeamsResource } from './en-US.js';

const ruRU: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Azure Bot в Microsoft Teams: пользователи упоминают его в канале и общаются в ветке сообщения.',
    account: 'Бот',
    tenant: 'клиент {{id}}',
  },
  capabilities: {
    messaging:
      'Получать сообщения в каналах с упоминанием бота и отвечать в их ветке.',
  },
  setup: {
    create: 'Создайте однотенантный Azure Bot на портале Azure:',
    portal: 'Портал Azure',
    ids: 'На его странице Configuration скопируйте Microsoft App ID и App Tenant ID.',
    secret:
      'В разделе Manage Password добавьте секрет клиента и скопируйте его значение.',
    channel: 'На странице Channels добавьте Microsoft Teams.',
    endpoint:
      'После сохранения укажите в качестве конечной точки обмена сообщениями адрес этого приложения, за которым следует {{endpoint}}.',
    endpointLater: 'адрес, показанный после сохранения',
    save: 'Введите их здесь и сохраните; кнопка «Проверить» выполнит вход бота в Microsoft.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'Регистрация приложения Azure Bot.',
    tenantId: 'ID клиента (tenant)',
    tenantIdHint:
      'Ваш клиент Microsoft Entra: в нём бот выполняет вход, а его участники, не являющиеся гостями, считаются вашими сотрудниками.',
    guidInvalid: 'Это GUID, например 00000000-0000-0000-0000-000000000000',
    appSecret: 'Секрет клиента',
    appSecretHint: 'Хранится в зашифрованном виде и больше не показывается.',
    multiTenant: 'Этот бот создан как мультитенантный',
    multiTenantHint:
      'Azure больше не предлагает этот вариант для новых ботов. Включайте только для бота, созданного до августа 2025 года.',
  },
};

export default ruRU;
