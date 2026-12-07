import type { GithubResource } from './en-US.js';

const ruRU: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'Учётная запись GitHub, подключённая через токен, и репозитории, к которым у неё есть доступ.',
    repositories_one: '{{count}} репозиторий',
    repositories_few: '{{count}} репозитория',
    repositories_many: '{{count}} репозиториев',
    repositories_other: '{{count}} репозитория',
  },
  capabilities: {
    issues:
      'Следить за задачами и комментариями к ним и создавать новые в репозитории.',
    pullRequests: 'Следить за пул-реквестами и комментариями к ним.',
    code: 'Читать код, файлы, коммиты и релизы репозиториев, например для агентов.',
  },
  setup: {
    token:
      'В разделе {{page}} создайте для нужных репозиториев детализированный (fine-grained) персональный токен доступа с правами: {{permissions}} — и введите его ниже в поле «Токен».',
    tokensPage: 'Настройки токенов GitHub',
    webhook:
      'Необязательно: в разделе Settings › Webhooks каждого репозитория добавьте Webhook на адрес этого приложения с окончанием {{endpoint}}, тип содержимого application/json и секретом, сгенерированным ниже в поле «Секрет Webhook»; выберите «Let me select individual events» и отметьте {{events}}.',
    endpointLater: 'адрес, показанный после сохранения',
    permissions: {
      issues: 'Issues — чтение и запись',
      pullRequests: 'Pull requests — только чтение',
      code: 'Contents — только чтение',
      metadata: 'Metadata — только чтение',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      'С ним изменения и комментарии задач и Pull Request приходят за секунды; без него связанные перечитываются каждые несколько минут.',
    token: 'Токен',
    webhookSecret: 'Секрет Webhook',
    repositories: 'Репозитории',
    repositoriesNone:
      'Токен пока не достаёт ни до одного репозитория. Выберите репозитории в настройках токена, затем сохраните или проверьте подключение.',
    repositoriesHint:
      'Репозитории, до которых достаёт токен, не более 100; обновляются при сохранении или проверке подключения.',
  },
};

export default ruRU;
