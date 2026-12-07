import type { LinearResource } from './en-US.js';

const ruRU: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'Задачи Linear, за которыми могут следить записи: заголовок, описание и состояние каждой читаются из Linear.',
  },
  capabilities: {
    issues: 'Следить за задачами и создавать новые в команде.',
  },
  setup: {
    token:
      'Создайте личный API-ключ в Linear в разделе Settings › Account › Security & access:',
    settingsPage: 'Настройки безопасности Linear',
    webhook:
      'В Linear в разделе Settings › API › Webhooks добавьте вебхук для событий Issue на адрес этого приложения с добавлением {{endpoint}}.',
    secret:
      'Скопируйте секрет подписи, который Linear показывает для вебхука. Вебхук необязателен: без него задачи перечитываются каждые несколько минут.',
    endpointLater: 'адрес, показанный после сохранения',
    save: 'Введите здесь ключ и секрет подписи и сохраните; «Проверить» проверяет ключ в Linear.',
  },
  form: {
    webhook:
      'С ним изменения задач приходят за секунды; без него связанные перечитываются каждые несколько минут.',
    token: 'API-ключ',
    tokenHint: 'Хранится в зашифрованном виде и больше не отображается.',
    webhookSecret: 'Секрет подписи вебхука',
    webhookSecretHint:
      'Секрет, который Linear создал для вебхука и которым подписывает каждую доставку.',
  },
};

export default ruRU;
