import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in ru-RU. The template does not ship this language, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'Обозреватель базы данных',
    description:
      'Просмотр подключений к базам данных, структуры таблиц, индексов и ограничений (только чтение).',
    connection: 'Подключение',
    chooseConnection: 'Выберите подключение',
    defaultConnection: 'По умолчанию',
    schemaManagement: {
      managed: 'Управляется приложением',
      external: 'Управляется извне',
    },
    tables: 'Таблицы',
    tablesIn: 'Таблицы в {{connection}}',
    searchTables: 'Поиск по имени или названию таблицы',
    clearSearch: 'Очистить поиск',
    tableCount_one: '{{count}} таблица',
    tableCount_other: 'Таблиц: {{count}}',
    tablesMatched_one: 'Подходит {{count}} таблица из {{total}}',
    tablesMatched_other: 'Подходит таблиц: {{count}} из {{total}}',
    loadingTables_one: 'Загрузка таблиц… прочитано: {{count}}',
    loadingTables_other: 'Загрузка таблиц… прочитано: {{count}}',
    truncated_one:
      'Показана только первая таблица ({{count}}); поиск охватывает только её.',
    truncated_other:
      'Показаны только первые таблицы ({{count}}); поиск охватывает только их.',
    partial_one:
      'Загрузка остановилась после {{count}} таблицы; поиск охватывает только её.',
    partial_other:
      'Загрузка остановилась, прочитано таблиц: {{count}}; поиск охватывает только их.',
    selectedHidden: 'Открытая таблица «{{table}}» не соответствует поиску.',
    kind: {
      table: 'Таблица',
      view: 'Представление',
      materializedView: 'Материализованное представление',
    },
    kindLabel: 'Вид',
    collectionName: 'Имя',
    tableName: 'Таблица',
    schema: 'Схема',
    fields: 'Поля',
    fieldsOf: 'Поля таблицы {{table}}',
    searchFields: 'Поиск по имени, названию, описанию или типу поля',
    fieldCount_one: '{{count}} поле',
    fieldCount_other: 'Полей: {{count}}',
    fieldsMatched_one: 'Подходит {{count}} поле из {{total}}',
    fieldsMatched_other: 'Подходит полей: {{count}} из {{total}}',
    column: {
      field: 'Поле',
      type: 'Тип и атрибуты',
      nullable: 'Допускает NULL',
      references: 'Ссылается на',
    },
    primaryKey: 'Первичный ключ',
    yes: 'Да',
    no: 'Нет',
    notReported: 'Не сообщается',
    notApplicable: 'Неприменимо',
    relationNullable: 'Связь, а не столбец',
    nullableTag: {
      yes: 'Допускает NULL',
      no: 'NOT NULL',
      unknown: 'Допустимость NULL не сообщается',
    },
    none: 'Нет',
    warnings_one: '{{count}} замечание проверки',
    warnings_other: 'Замечаний проверки: {{count}}',
    warningDescription: 'Некоторые сведения могут быть неполными.',
    backToTables: 'Все таблицы',
    selectTable: 'Выберите таблицу, чтобы увидеть её поля.',
    loading: 'Загрузка',
    signIn: 'Войти',
    retry: 'Повторить',
    notice: {
      unauthenticated: 'Сеанс истёк',
      forbidden: 'У вас нет прав на просмотр баз данных',
      connectionNotFound: 'Такого подключения нет',
      tableNotFound: 'Такой таблицы нет в этом подключении',
      unavailable: 'База данных сейчас недоступна',
      failed: 'Не удалось загрузить сведения о базе данных',
      noConnections: 'Подключения к базам данных не настроены',
      noTables: 'В этом подключении нет таблиц',
      noFields: 'В этой таблице нет полей',
      unresolvable:
        'Сохранённое определение этой таблицы не совпадает с базой данных, поэтому её нельзя показать. Попросите администратора привести их в соответствие.',
      nameConflict:
        'Имя одной из таблиц не подходит под правила именования подключения, или две таблицы получают по ним одинаковое имя, поэтому список таблиц показать нельзя. Переименуйте таблицу или измените настройки именования подключения.',
      tableNameConflict:
        'Имя этой таблицы не подходит под правила именования подключения или совпадает с именем другой таблицы, поэтому её сведения показать нельзя. Переименуйте таблицу или измените настройки именования подключения.',
      readDenied: 'У учётной записи базы данных нет права читать эту схему',
      invalidRequest: 'База данных отклонила этот запрос',
      timeout: 'База данных не ответила вовремя',
    },
    hint: {
      noConnections:
        'Добавьте подключение в разделе database.connections файла config.yml и перезапустите приложение.',
      noTables:
        'Таблицы появятся здесь, когда будут созданы в этой базе данных.',
      noFields: 'Поля появятся здесь, когда будут добавлены в эту таблицу.',
    },
    tableCount_few: 'Таблиц: {{count}}',
    tableCount_many: 'Таблиц: {{count}}',
    tablesMatched_few: 'Подходит таблиц: {{count}} из {{total}}',
    tablesMatched_many: 'Подходит таблиц: {{count}} из {{total}}',
    loadingTables_few: 'Загрузка таблиц… прочитано: {{count}}',
    loadingTables_many: 'Загрузка таблиц… прочитано: {{count}}',
    truncated_few:
      'Показаны только первые таблицы ({{count}}); поиск охватывает только их.',
    truncated_many:
      'Показаны только первые таблицы ({{count}}); поиск охватывает только их.',
    partial_few:
      'Загрузка остановилась, прочитано таблиц: {{count}}; поиск охватывает только их.',
    partial_many:
      'Загрузка остановилась, прочитано таблиц: {{count}}; поиск охватывает только их.',
    fieldCount_few: 'Полей: {{count}}',
    fieldCount_many: 'Полей: {{count}}',
    fieldsMatched_few: 'Подходит полей: {{count}} из {{total}}',
    fieldsMatched_many: 'Подходит полей: {{count}} из {{total}}',
    warnings_few: 'Замечаний проверки: {{count}}',
    warnings_many: 'Замечаний проверки: {{count}}',
    refresh: 'Обновить',
    tableComment: 'Комментарий:',
    structureView: 'Вид структуры',
    view: {
      logical: 'Логическое определение',
      physical: 'Физическая структура',
    },
    attribute: {
      default: 'По умолчанию: {{value}}',
      autoIncrement: 'Автоинкремент',
      unique: 'Уникальное',
      length: 'Длина: {{value}}',
      precision: 'Точность: {{value}}',
      values_one: '{{count}} вариант',
      values_other: 'Вариантов: {{count}}',
      values_few: 'Вариантов: {{count}}',
      values_many: 'Вариантов: {{count}}',
    },
    relation: {
      belongsTo: 'Многие к одному',
      hasOne: 'Один к одному',
      hasMany: 'Один ко многим',
      belongsToMany: 'Многие ко многим',
    },
    indexes: 'Индексы',
    constraints: 'Ограничения',
    itemCount_one: '{{count}} элемент',
    itemCount_other: 'Элементов: {{count}}',
    itemCount_few: 'Элементов: {{count}}',
    itemCount_many: 'Элементов: {{count}}',
    index: {
      partial: 'Частичный',
      valid: 'Действителен',
      invalid: 'Недействителен',
    },
    sql: {
      viewDefinition: 'Определение представления (SQL только для чтения)',
      copy: 'Копировать SQL',
      copied: 'SQL скопирован',
      copyFailed: 'Не удалось скопировать SQL',
      expand: 'Показать всё',
      collapse: 'Свернуть',
    },
    physical: {
      loading: 'Чтение физической структуры',
      columns: 'Столбцы',
      foreignKeys: 'Внешние ключи',
      indexes: 'Индексы',
      constraints: 'Ограничения уникальности и проверки',
      noDefault: 'Нет значения по умолчанию',
    },
    warning: {
      partial: 'Удалось прочитать только часть: {{aspect}}.',
      incomplete: 'Удалось прочитать только часть: {{aspect}}.',
      unsupported: 'Эта база данных не сообщает: {{aspect}}.',
      jsonDefault:
        'Значение по умолчанию JSON-поля не является корректным JSON; оно показано в том виде, в каком его записала база данных.',
    },
    aspect: {
      columns: 'столбцы',
      primaryKey: 'первичный ключ',
      uniqueConstraints: 'ограничения уникальности',
      indexes: 'индексы',
      foreignKeys: 'внешние ключи',
      checkConstraints: 'проверочные ограничения',
      comments: 'комментарии',
      viewDefinition: 'определение представления',
      unknown: 'структура',
    },
  },
  pendingFeedback: {
    working: 'Выполняется…',
    longWait: 'Это занимает больше времени, чем обычно. Можно подождать ещё.',
  },
  taskProgress: {
    queued: 'Ожидает запуска',
    running: 'Выполняется',
    completed: 'Завершено',
    failed: 'Ошибка',
    canceled: 'Отменено',
    count: '{{processed}} из {{total}}',
    processed: 'Обработано: {{processed}}',
    background: 'Работа продолжится, если вы покинете эту страницу.',
  },
  listFeedback: {
    loading: 'Загрузка',
    forbidden: 'Доступ запрещён',
    unauthenticated: 'Сеанс истёк',
    refreshFailed: 'Не удалось обновить; показаны прежние данные',
    retry: 'Повторить',
    retrying: 'Повторная попытка…',
    clear: 'Сбросить фильтры',
    signIn: 'Войти',
  },
  flowDiagram: {
    controls: 'Управление схемой',
    fitView: 'Вписать в экран',
    fullscreen: 'Во весь экран',
    exitFullscreen: 'Выйти из полноэкранного режима',
    escapeHint: 'Нажмите Escape, чтобы выйти',
    leavesTo: 'Переходит в',
    arrivesFrom: 'Приходит из',
    otherRoutes: 'Другие пути',
    minimap: 'Обзор схемы',
    configure: 'Настроить',
    overview: 'Обзор схемы',
    actualSize: 'Фактический размер',
    states: 'Состояния',
    transitions: 'Переходы',
    configurable: 'Параметры',
    current: 'Текущее',
    visited: 'Пройдено',
    initial: 'Начальное',
    final: 'Конечное',
    state: 'Состояние',
    zoomOut: 'Уменьшить',
    zoomIn: 'Увеличить',
    fit: 'Вписать в экран',
    empty: 'Нет состояний для отображения.',
    loading: 'Построение схемы…',
    failed: 'Не удалось построить эту схему.',
    nodeHelp: 'Нажмите Enter или Пробел, чтобы выбрать состояние.',
    edgeHelp: 'Нажмите Enter или Пробел, чтобы выбрать переход.',
  },
  settings: {
    listChanged: 'Список изменился. Повторите попытку.',
    setup: {
      title: 'Предварительные условия функции',
      checking: 'Проверка текущей конфигурации…',
      checkAgain: 'Проверить снова',
      ready: 'Проверенные предварительные условия выполнены.',
      missing: 'Проверьте пункты конфигурации ниже.',
      manageMembers: 'Управление участниками',
      manageMembersFor: 'Управление участниками роли {{role}}',
      unavailable: 'Сейчас проверить не удаётся. Повторите попытку.',
      signIn: 'Ваш сеанс истёк. Войдите снова, чтобы проверить конфигурацию.',
      forbidden:
        'У вас нет доступа для проверки этой конфигурации. Обратитесь к администратору.',
      invalid:
        'Это предварительное условие не удалось проверить. Попросите разработчиков приложения проверить его конфигурацию.',
    },
    permissionManagement: 'Управление разрешениями',
    defaultAccess: {
      title: 'Области данных по умолчанию',
    },
    identityConflict: 'Эта эл. почта или имя пользователя уже используется.',
    signInAgain: 'Войти снова',
    title: 'Системные настройки',
    back: 'Назад',
    navigation: 'Навигация по настройкам',
    personal: {
      title: 'Личные настройки',
      navigation: 'Навигация по личным настройкам',
      empty: 'Личных настроек пока нет.',
      appearance: {
        title: 'Предпочтения',
        description: 'Выберите язык интерфейса, цветовую схему и тему.',
        pageDescription:
          'Выберите язык интерфейса, цветовую схему и тему. Изменения действуют только для вашей учётной записи.',
        languageSection: 'Язык',
        language: 'Язык интерфейса',
        appearanceSection: 'Цветовая схема и тема',
        preset: 'Тема',
      },
    },
    home: {
      empty: 'Доступных вам настроек пока нет.',
    },
    permissionManagementDescription:
      'Задайте, что каждая роль может открывать и делать и какие данные видеть.',
    users: 'Пользователи',
    roles: 'Роли и разрешения',
    newUser: 'Новый пользователь',
    newRole: 'Новая роль',
    editRole: 'Изменить роль',
    name: 'Имя',
    enabled: 'Включён',
    disabled: 'Отключён',
    cancel: 'Отмена',
    saving: 'Сохранение…',
    confirm: 'Подтвердить',
    discardTitle: 'Отменить изменения?',
    discardHint: 'Ваши несохранённые изменения будут потеряны.',
    failed: 'Не удалось выполнить запрос. Повторите попытку.',
    invalidRequest:
      'Некоторые значения недопустимы. Проверьте введённые данные или фильтры и повторите попытку.',
    retry: 'Повторить',
    loading: 'Загрузка',
    denied: 'У вас нет доступа. Обратитесь к администратору.',
    missing: 'Эта запись не существует или удалена.',
    conflict:
      'Запрос конфликтует с текущими данными. Проверьте актуальную запись, прежде чем повторить попытку.',
    sessionEnded: 'Ваш сеанс завершён. Войдите снова.',
    access: 'Доступ',
    open: 'Открыть системные настройки',
    leave: 'Выйти из системных настроек',
    search: 'Поиск по настройкам',
    clearSearch: 'Очистить поиск',
    noMatches: 'Подходящих настроек нет',
  },
  'auth.passwordResetSuccess': 'Ваш пароль сброшен. Войдите с новым паролем.',
  'auth.requestNewResetLink': 'Запросить новую ссылку для сброса',
  formFeedback: {
    required: 'Заполните это поле.',
    invalidValue: 'Проверьте это значение.',
    field: 'Это значение не принято. Проверьте его и повторите попытку.',
    invalid: 'Проверьте отмеченные поля и повторите попытку.',
    failed:
      'Не удалось сохранить. Введённые данные сохранены. Повторите попытку.',
    network:
      'Не удалось подключиться. Проверьте подключение и повторите попытку. Введённые данные сохранены.',
    denied:
      'С текущими правами доступа вы не можете отправить эту форму. Введённые данные сохранены.',
  },
  'deviceApproval.title': 'Авторизация устройства',
  'deviceApproval.description':
    'Командная строка или другое устройство запрашивает вход от вашего имени. Подтверждайте, только если вы сами начали вход.',
  'deviceApproval.enterCode':
    'Введите код, который показывает ваше устройство.',
  'deviceApproval.codeLabel': 'Код',
  'deviceApproval.continue': 'Продолжить',
  'deviceApproval.checking': 'Проверка кода…',
  'deviceApproval.confirm':
    'Убедитесь, что этот код совпадает с кодом на вашем устройстве.',
  'deviceApproval.client': 'Запрос от {{client}}',
  'deviceApproval.approve': 'Подтвердить',
  'deviceApproval.approving': 'Подтверждение…',
  'deviceApproval.deny': 'Отклонить',
  'deviceApproval.denying': 'Отклонение…',
  'deviceApproval.approved':
    'Устройство подтверждено. Вернитесь в терминал, чтобы продолжить; эту страницу можно закрыть.',
  'deviceApproval.denied':
    'Запрос отклонён. Вход на устройстве не выполнен; эту страницу можно закрыть.',
  'deviceApproval.expired':
    'Срок действия кода истёк. Начните вход на устройстве заново.',
  'deviceApproval.invalid':
    'Этот код недействителен. Сверьте его с устройством и повторите попытку.',
  'deviceApproval.notYours':
    'Этот код уже подтверждается другой учётной записью.',
  'deviceApproval.error': 'Что-то пошло не так. Повторите попытку.',
  'deviceApproval.retry': 'Повторить',
  'deviceApproval.otherCode': 'Ввести другой код',
  'auth.welcome': 'С возвращением',
  'auth.loginDescription':
    'Войдите с именем пользователя или эл. почтой и паролем.',
  'auth.registerTitle': 'Создание учётной записи',
  'auth.registerDescription': 'Создайте учётную запись, чтобы начать работу.',
  'auth.registrationAccepted': 'Запрос на регистрацию отправлен',
  'auth.registrationGuidance':
    'Попробуйте войти с отправленными именем пользователя и паролем. Если для этого адреса уже есть учётная запись, новые данные не вступят в силу. Войдите в исходную учётную запись или восстановите пароль. Перед входом выполните инструкции по подтверждению, которые даёт приложение.',
  'auth.forgotTitle': 'Забыли пароль',
  'auth.forgotDescription':
    'Введите адрес эл. почты, и мы отправим ссылку для сброса, если такая учётная запись существует.',
  'auth.passwordResetUnavailable':
    'Самостоятельный сброс пароля не включён. Обратитесь к администратору, чтобы сбросить пароль.',
  'auth.capabilityLoadFailed':
    'Не удалось проверить доступность сброса пароля.',
  'auth.retry': 'Повторить',
  'auth.loading': 'Загрузка',
  'auth.resetDescription': 'Выберите новый пароль для своей учётной записи.',
  'auth.resetTitle': 'Сброс пароля',
  'auth.identifier': 'Имя пользователя или эл. почта',
  'auth.password': 'Пароль',
  'auth.signIn': 'Войти',
  'auth.signingIn': 'Вход…',
  'auth.hidePassword': 'Скрыть пароль',
  'auth.showPassword': 'Показать пароль',
  'auth.forgotLink': 'Забыли пароль?',
  'auth.noAccount': 'Нет учётной записи?',
  'auth.signUp': 'Зарегистрироваться',
  'auth.createAccount': 'Создать учётную запись',
  'auth.creatingAccount': 'Создание учётной записи…',
  'auth.name': 'Имя',
  'auth.username': 'Имя пользователя',
  'auth.email': 'Эл. почта',
  'auth.confirmPassword': 'Подтверждение пароля',
  'auth.existingAccount': 'Уже есть учётная запись?',
  'auth.passwordMismatch': 'Пароли не совпадают.',
  'auth.resetting': 'Сброс…',
  'auth.newPassword': 'Новый пароль',
  'auth.confirmNewPassword': 'Подтверждение нового пароля',
  'auth.invalidResetLink':
    'Эта ссылка для сброса пароля недействительна или устарела.',
  'auth.backToSignIn': 'Назад ко входу',
  'auth.sendResetLink': 'Отправить ссылку для сброса',
  'auth.sending': 'Отправка…',
  'auth.resetSent':
    'Если учётная запись существует, ссылка для сброса отправлена.',
  'auth.rememberPassword': 'Вспомнили пароль?',
  'auth.methods': 'Способы входа',
  'auth.or': 'Или продолжите через',
  'auth.continueWith': 'Продолжить через {provider}',
  'auth.about': 'Об этом приложении',
  'auth.platform': 'ИИ-нативная платформа приложений',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': 'Создавайте надёжные бизнес-системы',
  'auth.marketingDescription':
    'Дайте ИИ гибкий фронтенд-фреймворк, чтобы формировать любой интерфейс, а NocoBase защитит данные, разрешения и управление под ним.',
  'auth.frontend': 'ИИ-нативный фронтенд',
  'auth.frontendDescription':
    'Свободно собирайте интерфейсы на гибком фреймворке.',
  'auth.foundation': 'Основа NocoBase',
  'auth.foundationDescription':
    'Надёжные данные, контроль доступа и управление.',
  'auth.extensible': 'Расширяемость',
  'auth.extensibleDescription':
    'Настраивайте с помощью конфигурации, точек расширения, плагинов или замены отдельных исходных файлов.',
  'auth.marketingFooter': 'Свобода сверху. Уверенность в основе.',
  'status.loading': 'Загрузка',
  'status.refreshing': 'Обновление',
  'status.loadingPage': 'Загрузка страницы',
  'status.denied': 'Доступ запрещён',
  'status.pageFailed': 'Не удалось загрузить страницу',
  'status.retry': 'Повторить',
  'status.reloadPage': 'Перезагрузить страницу',
  'status.retryFailedDescription':
    'Загрузить по-прежнему не удаётся. Может помочь перезагрузка всей страницы; несохранённые изменения на этой странице могут быть потеряны.',
  'navigation.brandHome': 'Главная {{title}}',
  'routeOverlay.close': 'Закрыть',
  'routeOverlay.discardTitle': 'Отменить изменения?',
  'routeOverlay.discardDescription': 'Изменения не сохранены и будут потеряны.',
  'routeOverlay.keepEditing': 'Продолжить редактирование',
  'routeOverlay.discard': 'Отменить',
  'status.deniedDescription': 'У вас нет разрешения на доступ: {{label}}.',
  'status.deniedPage': 'У вас нет прав на открытие этой страницы.',
  'status.routeFailedDescription':
    'Не удалось загрузить маршрут {{label}} из {{packageName}}.',
  shell: {
    basedOnTemplate: 'На основе шаблона {{name}} v{{version}}',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'Создавайте с ИИ. Создавайте на NocoBase.',
  },
  home: {
    platform: 'Создавайте надёжные бизнес-системы с ИИ и NocoBase',
    title: 'Опишите — и агент создаст',
    description:
      'Это приложение разрабатывается в диалоге с вашим агентом для программирования. Простыми словами расскажите, что нужно бизнесу, и он напишет в этом проекте страницы, модели данных, API и бизнес-процессы.',
    steps: {
      describe: {
        title: 'Опишите задачу',
        description:
          'Скажите, кто будет пользоваться, какие данные хранить и что должно происходить.',
      },
      build: {
        title: 'Доверьте работу агенту',
        description:
          'Он изучит этот проект и его встроенные возможности, а затем напишет код.',
      },
      review: {
        title: 'Проверьте и доработайте',
        description:
          'Обновите страницу, чтобы попробовать, и так же попросите внести изменения.',
      },
    },
    example: {
      title: 'Попробуйте такой запрос',
      text: 'Создай приложение для заказов на закупку.\n\nУ заказа есть номер, позиция, заявитель, сумма и статус согласования. Заявители создают заказы и видят только свои; проверяющие видят все ожидающие заказы и одобряют или отклоняют их.\nПосле решения уведомляй заявителя во «Входящих» со ссылкой на заказ.',
      hint: 'Вставьте это в Claude Code, Codex, Cursor или любой другой агент для программирования, открытый в этом проекте.',
    },
    capabilitiesTitle: 'Встроенные возможности',
    capabilitiesDescription:
      'Эти возможности готовы к использованию, и ваш агент применяет их при создании бизнес-логики.',
    prompt: {
      copy: 'Копировать',
      copiedShort: 'Скопировано',
      copied: 'Промпт скопирован',
      copyFailed:
        'Не удалось скопировать. Выделите текст и скопируйте его вручную.',
    },
    capabilitiesDescriptionWithNotEnabled:
      'Эти возможности входят в приложение, и ваш агент использует их при разработке. Отмеченные «Не включено» уже установлены: откройте любую, чтобы узнать, как её включить.',
    notEnabled: 'Не включено',
    notEnabledLabel: '{{title}}, не включено. Как включить',
    capabilities: {
      approvals: {
        title: 'Согласования',
        description:
          'Отправляйте и обрабатывайте согласования, просматривайте записи и управляйте версиями процессов согласования.',
      },
      auth: {
        title: 'Аутентификация',
        description:
          'Вход, регистрация, сброс пароля, двухфакторная проверка и единый вход для компании.',
      },
      authorization: {
        title: 'Разрешения',
        description:
          'Определяйте, кто открывает какие страницы, выполняет какие действия и видит какие данные.',
      },
      workflow: {
        title: 'Рабочие процессы',
        description:
          'Проводите бизнес-записи по этапам с ожиданием, тайм-аутами и повторными попытками.',
      },
      scheduler: {
        title: 'Запланированные задания',
        description:
          'Запускайте бизнес-обработку по расписанию и смотрите, когда задание запустится в следующий раз и чем закончилось.',
      },
      notification: {
        title: 'Уведомления',
        description:
          'Отправляйте сообщения через входящие, эл. почту или чат-ботов при бизнес-событиях.',
      },
      mail: {
        title: 'Эл. почта',
        description:
          'Подключайте почтовые ящики Gmail, Microsoft 365 или IMAP, чтобы читать, отвечать и отправлять деловую почту.',
      },
      file: {
        title: 'Хранилище файлов',
        description: 'Выберите, где хранятся вложения и загруженные файлы.',
      },
      agents: {
        title: 'ИИ-агент',
        description:
          'Встроенный помощник для диалога: навыки, выбор модели и учёт использования.',
      },
      knowledge: {
        title: 'База знаний',
        description:
          'Упорядочивайте документы и командные правила, ищите по смыслу и передавайте их ИИ-агенту как контекст.',
      },
      users: {
        title: 'Пользователи',
        description:
          'Приглашайте участников и управляйте учётными записями и подразделениями.',
      },
      apiKeys: {
        title: 'API-ключи',
        description:
          'Выпускайте ключи для интеграций и скриптов, просматривайте и отзывайте их в любой момент.',
      },
      databaseExplorer: {
        title: 'Обозреватель базы данных',
        description:
          'Просматривайте таблицы, поля, индексы и ограничения баз данных приложения (только чтение).',
      },
      appearance: {
        title: 'Оформление и язык',
        description:
          'Переключайте тему, светлый или тёмный режим и язык интерфейса.',
      },
    },
  },
  appearance: {
    title: 'Оформление',
    mode: 'Цветовая схема',
    preset: 'Тема',
    light: 'Светлый',
    dark: 'Тёмный',
    system: 'Системный',
    themes: {
      default: 'Просторная',
      compact: 'Компактная',
    },
    saveFailed: 'Не удалось сохранить настройку. Повторите попытку.',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: 'Готово',
    close: 'Закрыть',
    save: 'Сохранить',
    cancel: 'Отмена',
    confirm: 'Подтвердить',
    language: 'Язык',
  },
  notices: {
    serverLocaleFallback:
      'Сервер не поддерживает этот язык, поэтому сообщения сервера будут на английском.',
    languageChangeFailed: 'Не удалось сменить язык. Повторите попытку.',
  },
  account: {
    signOutFailed: 'Не удалось выйти. Повторите попытку.',
    openMenu: 'Открыть меню учётной записи',
    fallback: 'Учётная запись',
    signOut: 'Выйти',
    signingOut: 'Выход…',
  },
  navigation: {
    resources: 'Ресурсы',
    home: 'Обзор',
    open: 'Открыть навигацию',
    close: 'Закрыть навигацию',
    expand: 'Развернуть навигацию',
    collapse: 'Свернуть навигацию',
    toggle: 'Развернуть или свернуть навигацию',
    label: 'Навигация приложения',
    description: 'Перейти на страницу этого приложения.',
    breadcrumb: 'Навигационная цепочка',
    breadcrumbMore: 'Показать промежуточные уровни',
    moreActions: 'Другие действия',
    back: 'Назад',
    backTo: 'Назад: {{label}}',
  },
  dataTable: {
    noResults: 'Нет результатов.',
    sortAscending: 'По возрастанию',
    sortDescending: 'По убыванию',
    sort: 'Сортировка',
    sortBy: 'Сортировать по',
    filters: 'Фильтры',
    filtersApplied: 'Фильтры ({{count}})',
    selectPage: 'Выбрать всё на этой странице',
    hideColumn: 'Скрыть',
    view: 'Вид',
    toggleColumns: 'Показать или скрыть столбцы',
    selectedCount: 'Выбрано строк: {{selected}} из {{total}}.',
    rowsPerPage: 'Строк на странице',
    pageOf: 'Страница {{page}} из {{pageCount}}',
    firstPage: 'На первую страницу',
    previousPage: 'На предыдущую страницу',
    nextPage: 'На следующую страницу',
    lastPage: 'На последнюю страницу',
    filter: 'Фильтр',
    conditionField: 'Поле',
    conditionOp: 'Условие',
    conditionValue: 'Значение',
    addCondition: 'Добавить фильтр',
    removeCondition: 'Удалить {{condition}}',
    ops: {
      eq: 'равно',
      ne: 'не равно',
      contains: 'содержит',
      gte: 'не меньше',
      lte: 'не больше',
      empty: 'пусто',
      notEmpty: 'не пусто',
    },
    resizeColumn:
      'Перетащите, чтобы изменить ширину; двойной щелчок подгоняет под содержимое',
  },
  datePicker: {
    placeholder: 'Выберите дату',
    rangePlaceholder: 'Выберите период',
    clear: 'Очистить',
  },
  'network.offline': 'Нет подключения. Проверьте сетевое соединение.',
  'network.unstable':
    'Сетевое соединение нестабильно, поэтому страницы пока не обновляются автоматически. Переподключение…',
  'network.retry': 'Повторить сейчас',
  'network.showMore': 'Показать уведомление полностью',
  'network.showLess': 'Свернуть',
  'navigation.contentFailed': 'Не удалось загрузить навигацию.',
};

export default system;
