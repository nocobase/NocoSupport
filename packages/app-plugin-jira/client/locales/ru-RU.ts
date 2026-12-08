import type { JiraResource } from './en-US.js';

const ruRU: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'Рабочие элементы Jira Cloud, за которыми могут следить записи: сводка, описание и статус каждого читаются из Jira.',
  },
  purposes: {
    issues: 'Рабочие элементы',
  },
  capabilities: {
    issues: 'Следить за рабочими элементами и создавать новые в проекте.',
  },
  setup: {
    token:
      'Войдите в Atlassian под учётной записью, от имени которой действует подключение, и создайте API-токен:',
    tokensPage: 'API-токены Atlassian',
    webhook:
      'В Jira в разделе Settings › System › WebHooks создайте вебхук на адрес этого приложения с добавлением {{endpoint}} и укажите секрет, сгенерированный ниже в поле «Секрет вебхука».',
    events:
      'Отметьте события Issue: created, updated и deleted. Вебхук необязателен: без него рабочие элементы перечитываются каждые несколько минут.',
    endpointLater: 'адрес, показанный после сохранения',
    save: 'Введите здесь ваш сайт Jira Cloud (например, acme.atlassian.net), email учётной записи, токен и тот же секрет и сохраните; «Проверить» выполняет вход в Jira.',
  },
  form: {
    webhook:
      'С ним изменения рабочих элементов приходят за секунды; без него связанные перечитываются каждые несколько минут.',
    site: 'Сайт',
    email: 'Email учётной записи',
    token: 'API-токен',
    webhookSecret: 'Секрет вебхука',
  },
};

export default ruRU;
