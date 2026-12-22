// Russian server-side copy: in-app notification text and channel notification posts.
import type { AppServerResource } from './en-US.js';

const ruRU: AppServerResource = {
  scheduler: {
    prune: {
      title: 'Очистка квитанций отправки',
      description:
        'Удаляет просроченные квитанции, которые предотвращают повторную отправку.',
    },
    reminders: {
      title: 'Напоминания поддержки',
      description:
        'Каждые пять минут: по одному разу сообщает ответственным за тикеты о предупреждениях и нарушениях SLA, ответственным за задачи — о задачах со сроком в ближайшие 24 часа, ответственным за компании — об услугах, которые закончатся в течение 30 дней; повторяет неудавшиеся уведомления во входящих и публикует тикеты с нарушенным SLA и неназначенные тикеты в чаты из правил уведомлений.',
    },
    fileCleanup: {
      title: 'Очистка вложений',
      description:
        'Каждый час: удаляет загруженные файлы, которые никто не прикрепил в течение 24 часов, вместе с объектами в хранилище.',
    },
    knowledgeSync: {
      title: 'Синхронизация внешних документов',
      description:
        'Каждый час: заново читает источники внешних документов, для которых подошло время ежедневной или еженедельной синхронизации, и сохраняет их страницы как справочные статьи.',
    },
  },
  accounts: {
    chatServiceAccount:
      'Удалить служебную учётную запись этого канала чата нельзя. После отключения канал сохраняет её, чтобы использовать при повторном подключении.',
  },
  mail: {
    providerUnavailable: 'Выбранный почтовый сервис не настроен или отключён.',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: 'Ответ по {{label}} не дошёл до клиента',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'Задача потеряла связь с отслеживаемой Issue',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'Agent предлагает вам взять {{label}}',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: 'Не удалось синхронизировать внешние документы из {{label}}',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'Группа {{label}} ждёт привязки к компании',
      body: 'Там упомянули бота. Когда группа будет привязана, сообщения из неё станут тикетами.',
    },
    agentRunFailed: {
      title: 'Agent не смог поработать над {{label}}',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} назначает вам {{label}}',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} назначает вам задачу',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} упоминает вас в комментарии к задаче',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: 'Новое сообщение клиента по {{label}}',
      body: '{{customer}}: {{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}: клиент не отвечает уже {{days}} дн.',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} выполняет задачу «{{task}}» по {{label}}',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}: скоро срок — {{timer}}',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}: просрочено — {{timer}}',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} просит вас принять решение: {{label}}',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}}: {{outcome}}',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} комментирует {{label}}',
      body: '{{comment}}',
    },
    outcomes: { approved: 'одобрено', rejected: 'отклонено' },
    timers: {
      firstResponse: 'первый ответ',
      nextResponse: 'следующий ответ',
      resolution: 'решение',
    },
    approvalItems: {
      refund: 'Возврат средств',
      discount: 'Скидка',
      extendService: 'Продление услуги',
      outOfScope: 'Работы вне объёма услуг',
      other: 'Другое',
    },
    someone: 'Кто-то',
  },
  channelNotifications: {
    events: {
      ticketCreated: 'Новый тикет',
      ticketSlaBreached: 'Нарушен SLA',
      ticketUnassigned: 'Не назначен',
    },
    slaBreached: { content: 'Просрочено: {{timer}} (срок {{dueAt}})' },
    unassigned: {
      content: 'Никто не взял его через {{minutes}} мин. после создания',
    },
    timers: {
      firstResponse: 'Первый ответ',
      nextResponse: 'Следующий ответ',
      resolution: 'Решение',
    },
    owner: 'Ответственный: {{name}}',
    open: 'Открыть тикет',
    noOwner: 'Нет ответственного',
    unknownOwner: 'Неизвестно',
    test: {
      open: 'Открыть настройки',
      title: 'Тестовое уведомление',
      content: {
        ticketCreated: 'Новые тикеты будут публиковаться здесь.',
        ticketSlaBreached:
          'Тикеты, у которых истёк срок по SLA, будут публиковаться здесь.',
        ticketUnassigned:
          'Тикеты, которые никто не взял через {{minutes}} мин. после создания, будут публиковаться здесь.',
      },
    },
  },
};

export default ruRU;
