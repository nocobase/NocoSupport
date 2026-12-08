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
    create: 'Создайте однотенантный Azure Bot на портале Azure.',
    portal: 'портале Azure',
    ids: 'На его странице Configuration скопируйте Microsoft App ID и App Tenant ID; участники этого клиента, не являющиеся гостями, считаются вашими сотрудниками.',
    secret:
      'В разделе Manage Password добавьте секрет клиента и скопируйте его значение.',
    channel: 'На странице Channels добавьте Microsoft Teams.',
    endpoint:
      'После сохранения укажите в качестве конечной точки обмена сообщениями адрес этого приложения, за которым следует {{endpoint}}.',
    endpointLater: 'адрес, показанный после сохранения',
    save: 'Введите их здесь и сохраните; кнопка «Проверить» выполнит вход бота в Microsoft. Отмечайте мультитенантность только для бота, созданного так до августа 2025 года.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: 'ID клиента (tenant)',
    guidInvalid: 'Это GUID, например 00000000-0000-0000-0000-000000000000',
    appSecret: 'Секрет клиента',
    multiTenant: 'Этот бот создан как мультитенантный',
  },
};

export default ruRU;
