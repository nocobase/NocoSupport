import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in ja-JP. The template ships only English and Chinese, so this file is the application's own and a
 * template upgrade leaves it alone; one that adds keys to the English fails the type check here until they are
 * translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'データベースエクスプローラー',
    description:
      'アプリケーションのデータベース接続、テーブル、フィールドを閲覧します。',
    connection: '接続',
    chooseConnection: '接続を選択',
    defaultConnection: 'デフォルト',
    schemaManagement: {
      managed: 'アプリケーションが管理',
      external: '外部で管理',
    },
    tables: 'テーブル',
    tablesIn: '{{connection}} のテーブル',
    searchTables: 'テーブル名またはタイトルで検索',
    clearSearch: '検索をクリア',
    tableCount_one: '{{count}} 件のテーブル',
    tableCount_other: '{{count}} 件のテーブル',
    tablesMatched_one: '{{total}} 件中 {{count}} 件のテーブルが一致',
    tablesMatched_other: '{{total}} 件中 {{count}} 件のテーブルが一致',
    loadingTables_one: 'テーブルを読み込み中… {{count}} 件読み込み済み',
    loadingTables_other: 'テーブルを読み込み中… {{count}} 件読み込み済み',
    truncated_one:
      '最初の {{count}} 件のテーブルのみ表示しています。検索対象はこのテーブルのみです。',
    truncated_other:
      '最初の {{count}} 件のテーブルのみ表示しています。検索対象はこれらのテーブルのみです。',
    partial_one:
      '{{count}} 件のテーブルで読み込みが停止しました。検索対象はこれらのテーブルのみです。',
    partial_other:
      '{{count}} 件のテーブルで読み込みが停止しました。検索対象はこれらのテーブルのみです。',
    selectedHidden: '開いているテーブル「{{table}}」は検索条件に一致しません。',
    kind: {
      table: 'テーブル',
      view: 'ビュー',
      materializedView: 'マテリアライズドビュー',
    },
    kindLabel: '種類',
    collectionName: '名前',
    tableName: 'テーブル',
    schema: 'スキーマ',
    fields: 'フィールド',
    fieldsOf: '{{table}} のフィールド',
    searchFields: 'フィールド名、タイトル、型で検索',
    fieldCount_one: '{{count}} 件のフィールド',
    fieldCount_other: '{{count}} 件のフィールド',
    fieldsMatched_one: '{{total}} 件中 {{count}} 件のフィールドが一致',
    fieldsMatched_other: '{{total}} 件中 {{count}} 件のフィールドが一致',
    column: {
      field: 'フィールド',
      type: '型',
      nullable: 'NULL 許可',
      references: '参照先',
    },
    primaryKey: '主キー',
    yes: 'はい',
    no: 'いいえ',
    notReported: '未報告',
    notApplicable: '該当なし',
    relationNullable: 'リレーション（列ではありません）',
    nullableTag: {
      yes: 'NULL 許可',
      no: 'NOT NULL',
      unknown: 'NULL 許可は未報告',
    },
    none: 'なし',
    warnings_one: '{{count}} 件の検査メモ',
    warnings_other: '{{count}} 件の検査メモ',
    warningDescription: '一部の詳細が不完全な可能性があります。',
    backToTables: 'すべてのテーブル',
    selectTable: 'テーブルを選択するとフィールドが表示されます。',
    loading: '読み込み中',
    signIn: 'サインイン',
    retry: '再試行',
    notice: {
      unauthenticated: 'セッションの有効期限が切れました',
      forbidden: 'データベースを閲覧する権限がありません',
      connectionNotFound: 'この接続は存在しません',
      tableNotFound: 'このテーブルはこの接続に存在しません',
      unavailable: 'データベースは現在利用できません',
      failed: 'データベース情報を読み込めません',
      noConnections: 'データベース接続が構成されていません',
      noTables: 'この接続にはテーブルがありません',
      noFields: 'このテーブルにはフィールドがありません',
      noResults: '結果がありません',
    },
  },
  pendingFeedback: {
    working: '処理中…',
    longWait: 'いつもより時間がかかっています。このままお待ちいただけます。',
  },
  taskProgress: {
    queued: '開始待ち',
    running: '実行中',
    completed: '完了',
    failed: '失敗',
    canceled: 'キャンセル済み',
    count: '{{total}} 件中 {{processed}} 件',
    processed: '{{processed}} 件処理済み',
    background: 'このページを離れても処理は続きます。',
  },
  listFeedback: {
    loading: '読み込み中',
    empty: 'データがありません',
    noResults: '結果がありません',
    forbidden: 'アクセス権がありません',
    unauthenticated: 'セッションの有効期限が切れました',
    failed: '一覧を読み込めませんでした',
    refreshFailed: '更新に失敗しました。以前のデータを表示しています',
    retry: '再試行',
    retrying: '再試行しています…',
    clear: 'フィルターをクリア',
    signIn: 'サインイン',
  },
  flowDiagram: {
    controls: '図の操作',
    fitView: '全体を表示',
    fullscreen: '全画面表示',
    exitFullscreen: '全画面表示を終了',
    escapeHint: 'Esc キーで終了',
    leavesTo: '遷移先',
    arrivesFrom: '遷移元',
    otherRoutes: 'その他の経路',
    minimap: '図の概観',
    configure: '設定',
    overview: '図の概観',
    actualSize: '実寸',
    states: '状態',
    transitions: '遷移',
    configurable: 'パラメーター',
    current: '現在',
    visited: '通過済み',
    initial: '初期状態',
    final: '終了状態',
    state: '状態',
    zoomOut: '縮小',
    zoomIn: '拡大',
    fit: '全体を表示',
    empty: '表示する状態がありません。',
    loading: '図をレイアウト中…',
    failed: 'この図をレイアウトできません。',
    nodeHelp: 'Enter キーまたは Space キーで状態を選択します。',
    edgeHelp: 'Enter キーまたは Space キーで遷移を選択します。',
  },
  settings: {
    workflows: {
      title: 'ワークフロー管理',
      description: 'ワークフローの定義と実行履歴を表示します。',
      definitions: '定義',
      executions: '実行履歴',
      managementHint:
        'プロジェクトのリポジトリで、作成・変更・削除したいワークフローを Agent に伝えてください。',
      documentation: 'ドキュメントを見る',
      emptyExecutions: 'ワークフローの実行記録はまだありません。',
    },
    listChanged: '一覧が変更されました。もう一度お試しください。',
    setup: {
      title: '機能の前提条件',
      checking: '現在の設定を確認しています…',
      checkAgain: '再確認',
      ready: '確認した前提条件はすべて整っています。',
      missing: '以下の設定項目を確認してください。',
      manageMembers: 'メンバーを管理',
      manageMembersFor: '「{{role}}」のメンバーを管理',
      unavailable: '現在確認できません。もう一度お試しください。',
      signIn:
        'セッションの有効期限が切れました。再ログインして設定を確認してください。',
      forbidden:
        'この設定を確認する権限がありません。管理者に連絡してください。',
      invalid:
        'この前提条件を検証できませんでした。アプリケーションの管理者に設定の確認を依頼してください。',
    },
    permissionManagement: '権限管理',
    defaultAccess: {
      kindBusiness: '業務操作',
      kindTable: 'データテーブル',
      kindLabel: '{{title}}（{{kind}}）',
      noResourcesShort: '設定できる業務オブジェクトはありません',
      scopeInvalid:
        '有効なデータ範囲を選択するか、フィルター条件を入力してください。',
      deleteChanged:
        'このルールは変更または削除されました。一覧を更新しましたので、確認してから削除してください。',
      filterDescription:
        'このルールの下書きに条件を適用します。ルールを保存すると有効になります。',
      fieldLabels: {
        name: '名前',
        id: 'ID',
      },
      delete: '削除',
      title: '既定のデータ範囲',
      description:
        '操作権限を持つユーザーにデータへのアクセスを追加します。ロールで付与された範囲と合わせて適用され、制限ルールに従います。',
      manage: '既定のデータ範囲を管理',
      new: '新規既定範囲',
      edit: '既定範囲の詳細',
      resource: '業務オブジェクト',
      chooseResource: '業務オブジェクトを選択',
      action: '操作',
      scope: 'データ範囲',
      scopes: '操作とデータ範囲',
      none: '既定範囲なし',
      all: 'すべてのレコード',
      custom: 'カスタムフィルター',
      records: '選択したレコード（{{count}} 件）',
      retained: '既存の設定を維持',
      search: '業務オブジェクトまたはキーを検索',
      noResources:
        '利用できる業務オブジェクトにはすべて既定のルールがあるか、設定できるオブジェクトが登録されていません。',
      unsupported:
        'このルールには現在のプラグインカタログにない設定が含まれています。設定は保持され、読み取り専用で表示されます。',
      changed:
        '編集中にこのルールが変更または削除されました。再読み込みしてから保存してください。下書きは保存されていません。',
      duplicate:
        'このキーまたは業務オブジェクトにはすでに既定のルールがあります。別のキーを使用するか、既存のルールを編集してください。',
      invalid:
        'この設定は受け付けられません。業務オブジェクト、操作、データ範囲を確認してください。',
      keyRequired: 'options、subjects、records 以外のキーを入力してください。',
      resourceRequired: '業務オブジェクトを選択してください。',
      reload: 'ルールを再読み込み',
      saved: '既定範囲「{{name}}」を保存しました',
      deleted: '既定範囲「{{name}}」を削除しました',
      deleteTitle: '既定範囲「{{name}}」を削除しますか？',
      deleteHint:
        'このルールで付与されていた基本のアクセスが削除されます。既存のロールの付与とほかのルールはそのままです。この操作は元に戻せません。',
      back: '既定範囲に戻る',
      open: '表示 / 編集',
    },
    scopeHintFor: '「{{name}}」のデータ範囲について',
    scopeExplanation:
      '各範囲はそれぞれ対応するデータに適用されます。操作には、さらにその権限チェックを通過する必要があります。',
    noAdditionalScopeHint:
      'このロールはレコードを追加しません。実際のアクセスは他のロールや、既定・共有・制限のルールにもよります。',
    systemToolsHint:
      'システム設定とツールを管理します。付与する前に、各操作に含まれる機能を確認してください。',
    userAccountsHint:
      'ユーザー情報、アカウントのセキュリティ、ロールの割り当てを管理します。権限を 1 つずつ確認してください。',
    businessOperationsHint:
      'このロールが実行できる操作と、各操作で利用できるデータを選択します。',
    roleAssignment: 'ロールの割り当て',
    accountSecurity: 'アカウントのセキュリティ',
    userInformation: 'ユーザー情報',
    unnamedPage: '名前のないページ（{{path}}）',
    revokeRoles: 'ロールを取り消す',
    keyConflict: 'このロールキーはすでに使用されています。',
    userPermissions: 'ユーザーとアカウント',
    readUsers: 'ユーザーを表示',
    createUsers: 'ユーザーを作成',
    updateUsers: 'ユーザーを編集',
    inviteUsers: 'ユーザーを招待',
    deleteUsers: 'ユーザーを削除',
    resetUserPassword: 'パスワードをリセット',
    assignRole: 'ロールを割り当て',
    actionSaved: '「{{name}}」のアクセスを更新しました',
    identityConflict:
      'このメールアドレスまたはユーザー名はすでに使用されています。',
    signInAgain: '再ログイン',
    reload: 'ロールを再読み込み',
    title: 'システム設定',
    back: '戻る',
    navigation: '設定ナビゲーション',
    personal: {
      title: '個人設定',
      navigation: '個人設定ナビゲーション',
      empty: '個人設定はまだありません。',
      appearance: {
        title: '環境設定',
        description:
          'アカウントメニューの「言語」と「テーマ」と同じ設定です。このブラウザーでのみ適用されます。',
      },
    },
    home: {
      empty: '利用できる設定はまだありません。',
    },
    permissionManagementDescription:
      '各ロールが開けるページ、実行できる操作、閲覧できるデータを設定します。',
    users: 'ユーザー',
    roles: 'ロールと権限',
    rolesDescription: '各ロールがアクセスでき、実行できることを定義します。',
    roleSearch: 'ロール名を検索',
    newUser: '新規ユーザー',
    editUserFor: '{{name}} を編集',
    newRole: '新規ロール',
    editRole: 'ロールを編集',
    name: '名前',
    username: 'ユーザー名',
    email: 'メールアドレス',
    password: '初期パスワード',
    roleType: 'ロールの種類',
    roleName: 'ロール名',
    key: 'キー',
    status: 'ステータス',
    actions: '操作',
    actionsFor: '「{{name}}」の操作',
    all: 'すべてのステータス',
    enabled: '有効',
    disabled: '無効',
    clear: 'フィルターをクリア',
    noResults: '一致する結果はありません',
    clearHint: '別の条件で検索するか、フィルターをクリアしてください。',
    noUsers: 'ユーザーはまだいません',
    noRoles: 'ロールはまだありません',
    create: '作成',
    edit: '編集',
    save: '保存',
    cancel: 'キャンセル',
    saving: '保存中…',
    confirm: '確認',
    enable: '有効にする',
    disable: '無効にする',
    revokeSessions: 'セッションを取り消す',
    created: 'ユーザー「{{name}}」を作成しました',
    saved: '「{{name}}」を保存しました',
    rolesSaved: '「{{name}}」のロールを更新しました',
    required: 'この項目を入力してください',
    protected: '保護',
    custom: 'カスタム',
    protectedHint:
      'このロールは保護されています。明示的に許可された変更のみ行えます。',
    unsaved: '未保存の変更があります',
    discardTitle: '変更を破棄しますか？',
    discardHint: '未保存の変更は失われます。',
    failed: 'リクエストを完了できませんでした。もう一度お試しください。',
    invalidRequest:
      '一部の値が無効です。入力内容またはフィルターを確認して、もう一度お試しください。',
    retry: '再試行',
    loading: '読み込み中',
    denied: 'アクセス権がありません。管理者にお問い合わせください。',
    missing: 'このレコードは存在しないか、削除されています。',
    conflict:
      'リクエストが現在のデータと競合しています。最新のレコードを確認してから再試行してください。',
    sessionEnded: 'セッションが終了しました。再ログインしてください。',
    previous: '前へ',
    next: '次へ',
    total_one: '{{count}} 人のユーザー',
    total_other: '{{count}} 人のユーザー',
    access: 'アクセス',
    expandPermissionGroup: '{{name}} を展開',
    collapsePermissionGroup: '{{name}} を折りたたむ',
    pagesOutsideNavigation: 'ナビゲーション外のページ',
    configurationPermissions: '設定の権限',
    configurationPermissionsHint:
      'システム設定、ユーザー管理、業務設定へのアクセスと操作を管理します。アプリケーションに実際にある機能だけが表示されます。',
    permissionSearch: 'カテゴリ、グループ、権限を検索',
    permissionAll: 'すべて',
    permissionGranted: '付与済み',
    permissionUngranted: '未付与',
    permissionStatus: '付与状況',
    permissionClearSearch: '検索をクリア',
    permissionCollapseAll: 'すべて折りたたむ',
    permissionExpandAll: 'すべて展開',
    enabledOnly: '有効のみ',
    noPermissions: '設定できる権限はありません',
    permissionEmptyHint:
      'このロールで設定できる権限を公開するよう、アプリケーションの開発者に依頼してください。',
    permissionReadOnlyHint: 'これらの権限は読み取り専用です。',
    permissionManagedHint: 'この権限はアプリケーションが管理しています。',
    permissionSaveHint: '権限の変更は保存後に有効になります。',
    permissionCategories: '権限カテゴリ',
    selectAllPermissions: 'すべて',
    dataRanges: 'データ範囲（{{count}}）',
    selectVisiblePermissions: '「{{name}}」で表示中の権限を選択',
    permissionSummary: '{{total}} 件中 {{enabled}} 件が有効',
    preservedRecordScope: '既存の設定を維持',
    noRecordScope: '既定のルールを使う',
    permissionFilter: {
      limit: '最大 20 件の条件',
      configure: '条件',
      title: 'レコードフィルターを設定',
      description:
        'ロールの下書きに条件を適用します。ロールを保存すると有効になります。',
      all: 'すべての条件に一致',
      any: 'いずれかの条件に一致',
      field: 'フィールド',
      operator: '演算子',
      valueType: '値の種類',
      value: '値',
      text: 'テキスト',
      number: '数値',
      boolean: '真偽値',
      true: 'はい',
      false: 'いいえ',
      add: '条件を追加',
      remove: '削除',
      cancel: 'キャンセル',
      apply: '適用',
      invalid:
        '有効なフィールドを選択し、すべての値を入力してください。条件は 1 件以上必要です。',
      advanced:
        'この既存のフィルターは高度な条件を使用しています。明示的に設定し直さない限り、そのまま保持されます。',
      reconfigure: '設定し直す',
      operators: {
        $eq: '等しい',
        $ne: '等しくない',
        $includes: '含む',
        $gt: 'より大きい',
        $gte: '以上',
        $lt: 'より小さい',
        $lte: '以下',
        $empty: '空である',
        $notEmpty: '空ではない',
      },
    },
    copyOfRole: '{{name}}（コピー）',
    selectRole: 'ロールを選択',
    duplicateRole: '新しいロールとして複製',
    discardChanges: '変更を破棄',
    unrestrictedRole: 'すべての権限',
    openPage: 'ページを開く',
    escalation: {
      roles:
        'ロールを作成・変更できる人は、自分のロールを含むどのロールにも任意の権限を付与できます。サーバーは本人が持つ権限の範囲に制限しないため、信頼できる管理者にのみ付与してください。',
      users:
        'ロールを割り当てると、ユーザーはそのロールが許可するすべて（管理者ロールを含む）を得ます。信頼できる管理者にのみ付与してください。',
    },
    permissionEditor: {
      menusTab: 'ページアクセス',
      objectsTab: '業務操作',
      settingsTab: 'システム設定',
      tabCount: '{{count}} / {{total}}',
      noMenus: 'ページがありません',
      emptyPage:
        '「{{menu}}」はこのロールに開かれていますが、まだ{{object}}を閲覧できないため、ページは空で表示されます。',
      openView: '「{{action}}」をオンにする',
      opensWith: '「{{action}}」と一緒に表示',
      attention_one: '{{count}} 件のページに注意が必要です',
      attention_other: '{{count}} 件のページに注意が必要です',
      objects: '業務操作',
      search: 'オブジェクトまたは操作を検索',
      clearSearch: '検索をクリア',
      noResults: '一致するオブジェクトまたは操作はありません',
      empty:
        'このアプリケーションはまだ操作を宣言していません。「顧客を閲覧」などの操作は業務機能の開発時に宣言され、その後ここに表示されて、データ範囲を選んでオンにできます。',
      objectEnabled: '{{total}} 件中 {{enabled}} 件オン',
      objectOff: 'オフ',
      enableAll: 'すべてオン',
      viewOnly: '閲覧のみ',
      disableAll: 'すべてオフ',
      sameAsView: '閲覧と同じ（{{scope}}）',
      sameAsObjectView: '{{object}}の閲覧と同じ（{{scope}}）',
      needsView: '{{object}}の閲覧が必要',
      scopeFor: '{{action}}のデータ範囲',
      scopeForSlot: '{{action}}：{{scope}}',
      managed: 'アプリケーションが管理',
      unrestrictedTitle: 'すべての権限（制限なし）',
      unrestrictedDescription:
        'このロールは、後から追加されるものも含め、すべてのページを開き、すべてのデータに対してすべての操作を実行できます。設定項目はありません。',
      confirmDisable_one:
        '{{actions}}をオフにすると、それに依存する{{dependents}}もオフになります。',
      confirmDisable_other:
        '{{actions}}をオフにすると、それに依存する{{dependents}}もオフになります。',
      confirm: 'オフにする',
      dismiss: '閉じる',
      noticeScopeReset_one:
        '{{actions}}は再び閲覧の範囲（{{view}}）に従います。',
      noticeScopeReset_other:
        '{{actions}}は再び閲覧の範囲（{{view}}）に従います。',
      noticeAutoEnabled: '必要な{{actions}}も同時にオンにしました。',
      noticeStaysOff: '{{action}}はオフのままです。',
      noticeTurnOnFirst_one:
        '{{actions}}が必要ですが、これは自動ではオンになりません。先にオンにしてください。',
      noticeTurnOnFirst_other:
        '{{actions}}が必要ですが、これらは自動ではオンになりません。先にオンにしてください。',
      noticeManagedRequirement_one:
        '{{actions}}が必要ですが、アプリケーションが管理しているため、ここではオンにできません。',
      noticeManagedRequirement_other:
        '{{actions}}が必要ですが、アプリケーションが管理しているため、ここではオンにできません。',
      noticeManagedDependent_one:
        '何もオフにしていません：アプリケーションが管理する{{actions}}がこれに依存しています。',
      noticeManagedDependent_other:
        '何もオフにしていません：アプリケーションが管理する{{actions}}がこれに依存しています。',
    },
    recordScope: 'レコード範囲',
    levelFor: '「{{name}}」の範囲',
  },
  'auth.preparingSession': 'セッションを準備しています…',
  'auth.connectionFailed': '接続できません',
  'auth.connectionFailedDescription':
    'リアルタイム接続を準備できませんでした。再試行してアプリに入るか、ログアウトしてください。',
  'auth.passwordResetSuccess':
    'パスワードがリセットされました。新しいパスワードでログインしてください。',
  'auth.requestNewResetLink': 'リセットリンクを再申請',
  formFeedback: {
    required: 'この項目を入力してください。',
    invalidValue: 'この値を確認してください。',
    field:
      'この値は受け付けられませんでした。確認してからもう一度お試しください。',
    invalid: '強調表示された項目を確認してから、もう一度お試しください。',
    failed:
      '保存できませんでした。入力内容は保持されています。もう一度お試しください。',
    network:
      '接続できません。接続を確認してから、もう一度お試しください。入力内容は保持されています。',
    denied:
      '現在のアクセス権ではこのフォームを送信できません。入力内容は保持されています。',
  },
  'deviceApproval.title': 'デバイスを認可',
  'deviceApproval.description':
    'コマンドラインまたは別のデバイスが、あなたとしてログインしようとしています。ご自身でログインを開始した場合にのみ承認してください。',
  'deviceApproval.enterCode':
    'デバイスに表示されているコードを入力してください。',
  'deviceApproval.codeLabel': 'コード',
  'deviceApproval.continue': '続行',
  'deviceApproval.checking': 'コードを確認中…',
  'deviceApproval.confirm':
    'このコードがデバイスに表示されているものと一致することを確認してください。',
  'deviceApproval.client': '{{client}} からのリクエスト',
  'deviceApproval.approve': '承認',
  'deviceApproval.approving': '承認中…',
  'deviceApproval.deny': '拒否',
  'deviceApproval.denying': '拒否中…',
  'deviceApproval.approved':
    'デバイスを承認しました。ターミナルに戻って操作を続けてください。このページは閉じてかまいません。',
  'deviceApproval.denied':
    'リクエストを拒否しました。デバイスはログインしていません。このページは閉じてかまいません。',
  'deviceApproval.expired':
    'このコードは有効期限が切れています。デバイスでもう一度ログインを開始してください。',
  'deviceApproval.invalid':
    'このコードは無効です。デバイスの表示と照らし合わせて、もう一度お試しください。',
  'deviceApproval.notYours': 'このコードは別のアカウントで承認処理中です。',
  'deviceApproval.error': '問題が発生しました。もう一度お試しください。',
  'deviceApproval.retry': '再試行',
  'deviceApproval.otherCode': '別のコードを入力',
  'auth.welcome': 'おかえりなさい',
  'auth.loginDescription':
    'ユーザー名またはメールアドレスとパスワードでログインしてください。',
  'auth.registerTitle': 'アカウントを作成',
  'auth.registerDescription': 'アカウントを作成して始めましょう。',
  'auth.registrationAccepted': '登録リクエストを送信しました',
  'auth.registrationGuidance':
    '送信したユーザー名とパスワードでサインインしてみてください。このメールアドレスのアカウントが既にある場合、新しい情報は反映されません。元のアカウントでサインインするか、パスワードを再設定してください。サインインの前に、アプリケーションが示す確認手順に従ってください。',
  'auth.forgotTitle': 'パスワードをお忘れの場合',
  'auth.forgotDescription':
    'メールアドレスを入力してください。アカウントが存在する場合、リセットリンクをお送りします。',
  'auth.passwordResetUnavailable':
    'セルフサービスのパスワードリセットは有効になっていません。パスワードのリセットは管理者にお問い合わせください。',
  'auth.capabilityLoadFailed':
    'パスワードリセットが利用可能か確認できませんでした。',
  'auth.retry': '再試行',
  'auth.loading': '読み込み中',
  'auth.resetDescription': 'アカウントの新しいパスワードを設定してください。',
  'auth.resetTitle': 'パスワードをリセット',
  'auth.identifier': 'ユーザー名またはメールアドレス',
  'auth.password': 'パスワード',
  'auth.signIn': 'ログイン',
  'auth.signingIn': 'ログイン中…',
  'auth.hidePassword': 'パスワードを隠す',
  'auth.showPassword': 'パスワードを表示',
  'auth.forgotLink': 'パスワードをお忘れですか？',
  'auth.noAccount': 'アカウントをお持ちでない場合',
  'auth.signUp': '新規登録',
  'auth.createAccount': 'アカウントを作成',
  'auth.creatingAccount': 'アカウントを作成中…',
  'auth.name': '氏名',
  'auth.username': 'ユーザー名',
  'auth.email': 'メールアドレス',
  'auth.confirmPassword': 'パスワード（確認）',
  'auth.existingAccount': 'すでにアカウントをお持ちの場合',
  'auth.passwordMismatch': 'パスワードが一致しません。',
  'auth.resetting': 'リセット中…',
  'auth.newPassword': '新しいパスワード',
  'auth.confirmNewPassword': '新しいパスワード（確認）',
  'auth.invalidResetLink':
    'このパスワードリセットリンクは無効か、有効期限が切れています。',
  'auth.backToSignIn': 'ログインに戻る',
  'auth.sendResetLink': 'リセットリンクを送信',
  'auth.sending': '送信中…',
  'auth.resetSent': 'アカウントが存在する場合、リセットリンクを送信しました。',
  'auth.rememberPassword': 'パスワードを思い出した場合',
  'auth.methods': 'ログイン方法',
  'auth.or': 'または次の方法で続行',
  'auth.continueWith': '{provider} で続行',
  'auth.about': 'このアプリケーションについて',
  'auth.platform': 'AI ネイティブなアプリケーションプラットフォーム',
  'auth.marketingTitleFirst': 'AI + NocoBase',
  'auth.marketingTitleSecond': '信頼できる業務システムを構築',
  'auth.marketingDescription':
    'AI には柔軟なフロントエンドフレームワークで自在に体験を作らせ、その下のデータ、権限、ガバナンスは NocoBase が守ります。',
  'auth.frontend': 'AI ネイティブなフロントエンド',
  'auth.frontendDescription':
    '柔軟なフレームワーク上で、画面を自由に構成できます。',
  'auth.foundation': 'NocoBase の基盤',
  'auth.foundationDescription': '信頼できるデータ、アクセス制御、ガバナンス。',
  'auth.marketingFooter': '上は自由に。下は確実に。',
  'status.loading': '読み込み中',
  'status.refreshing': '更新中',
  'status.loadingPage': 'ページを読み込み中',
  'status.denied': 'アクセスが拒否されました',
  'status.pageFailed': 'ページを読み込めません',
  'status.retry': '再試行',
  'status.reloadPage': 'ページを再読み込み',
  'status.retryFailedDescription':
    'まだ読み込めません。ページ全体を再読み込みすると解決する場合がありますが、このページの未保存の変更は失われる可能性があります。',
  'navigation.brandHome': 'NocoSupport ホーム',
  'navigation.brandApps': 'NocoBase アプリケーション',
  'routeOverlay.close': '閉じる',
  'routeOverlay.discardTitle': '変更を破棄しますか？',
  'routeOverlay.discardDescription': '変更は保存されておらず、失われます。',
  'routeOverlay.keepEditing': '編集を続ける',
  'routeOverlay.discard': '破棄',
  'status.deniedDescription': '{{label}} にアクセスする権限がありません。',
  'status.routeFailedDescription':
    '{{packageName}} のルート {{label}} を読み込めませんでした。',
  shell: {
    basedOnTemplate: '{{name}} テンプレート v{{version}} ベース',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: '信頼できる業務システムを構築',
  },
  home: {
    platform: 'NocoBase · AI ネイティブなアプリケーションプラットフォーム',
    title: '伝えれば、Agent が構築します',
    description:
      'このアプリケーションは、コーディング Agent との対話で開発します。業務に必要なことを普段の言葉で伝えると、このプロジェクトのページ、データモデル、API、業務プロセスを Agent が書きます。',
    steps: {
      describe: {
        title: '要件を伝える',
        description:
          '誰が使うのか、どのデータを保持するのか、何が起きるべきかを伝えます。',
      },
      build: {
        title: 'Agent に構築させる',
        description:
          'このプロジェクトと組み込み機能を読み込んでから、コードを書きます。',
      },
      review: {
        title: '確認して調整',
        description:
          'ページを再読み込みして試し、変更があれば同じように依頼します。',
      },
    },
    example: {
      title: 'このように依頼してみましょう',
      text: '発注アプリケーションを作成してください。\n\n発注には、番号、品目、申請者、金額、承認ステータスがあります。申請者は発注を作成でき、自分の発注だけを閲覧できます。審査者は承認待ちのすべての発注を閲覧し、承認または却下します。\n判断が出たら、発注へのリンク付きで申請者に受信トレイで通知してください。',
      hint: 'このプロジェクトで開いた Claude Code、Codex、Cursor などのコーディング Agent に貼り付けてください。',
    },
    capabilitiesTitle: '組み込み機能',
    capabilitiesDescription:
      'Agent はこれらをゼロから作らず、そのまま利用します。いずれかを開くと、編集してコピーできるプロンプトが表示されます。',
    viewPrompts: 'プロンプトを表示（{{count}}）',
    prompt: {
      label: 'プロンプト',
      hint: 'コピーする前に、業務に合わせてプロンプトを編集してください。ダイアログを閉じると変更は保存されません。',
      copy: 'コピー',
      copiedShort: 'コピーしました',
      copied: 'プロンプトをコピーしました',
      copyFailed:
        'コピーできません。テキストを選択して手動でコピーしてください。',
      reset: '既定に戻す',
    },
    capabilities: {
      auth: {
        title: '認証',
        description:
          'ログイン、登録、パスワードリセット、社内シングルサインオン。',
        prompts: {
          disableSignUp: {
            label: '新規登録を停止',
            text: 'このアプリケーションは社員専用です。アカウントはすべて管理者が作成します。\nセルフ登録を無効にし、ログインページから登録リンクを削除してください。\n既存の社員は、引き続き自分のアカウントとパスワードでログインできるようにしてください。\nパスワードを忘れた場合のリンクは残してください。',
          },
          companySso: {
            label: '社内 SSO',
            text: '社員が OIDC を使って社内の ID プラットフォームでログインできるようにしてください。\n\nアカウントとパスワードによるログインは残し、「社内アカウント」ボタンを追加してください。\nボタンを押すと社内の ID プラットフォームが開き、ログインに成功したらアプリケーションのホームページに戻ります。\n\n初回ログイン時にアプリケーションのアカウントを作成できるようにし、プラットフォームの不変のユーザー識別子で識別してください。\n名前やメールアドレスの一致でアカウントを自動的に紐付けないでください。新しいアカウントにはアプリケーションの既定の権限を適用します。\n\nID プラットフォームの管理者が提供する必要がある情報と、登録が必要なコールバック URL を一覧にしてください。',
          },
          apiKeys: {
            label: 'API キー',
            text: 'アプリケーションの組み込みの API キー機能を使い、ユーザーメニューに「連携キー」の項目を追加してください。\n社員は自分が作成したキーだけを管理でき、作成時に用途と有効日数を入力します。\nキーの全体は作成直後に一度だけ表示し、すぐにコピーして保管するよう促してください。\n各キーの名前、識別できる一部の文字列、ステータス、有効期限、最終使用日時を一覧表示し、確認のうえ失効できるようにしてください。\n一覧、ログ、詳細のいずれにもキーの全体を表示しないでください。',
          },
        },
      },
      dataSources: {
        title: 'データソース',
        description:
          'アプリケーションのデータベースを選び、既存の外部データベースの業務データを利用します。',
        prompts: {
          postgres: {
            label: 'データベースを切り替え',
            text: 'アプリケーションのデータベースを SQLite から PostgreSQL に切り替えてください。\n接続情報はソースコードではなく、サーバーの実行時設定から読み込んでください。\nインストールが必要なデータベースドライバーと入力が必要な設定を説明し、既存のデータは自動では移行されないことを知らせてください。',
          },
          externalDatabase: {
            label: '外部データベース',
            text: '社内の既存の財務データベースを読み取り専用の外部データソースとして接続してください。そのテーブルは変更しないでください。\n仕入先番号でレコードを照合し、仕入先の詳細に「決済情報」セクションを追加して、決済サイクル、与信限度額、決済ステータスを出典を明記して表示してください。\n仕入先の連絡先情報は引き続きアプリケーションのデータベースから読み込み、決済データはインポートせずに外部データベースから直接読み込んでください。\n接続の認証情報はサーバーの実行時設定から読み込んでください。',
          },
        },
      },
      authorization: {
        title: '権限',
        description:
          '誰がどのページを開き、どの操作を実行し、どのレコードを閲覧できるかを制御します。',
        prompts: {
          jobs: {
            label: '職務',
            text: 'アプリケーションに「購買申請者」と「発注審査者」の職務を作成してください。\n購買申請者は発注ページに入り、自分が申請した発注を閲覧できます。\n発注審査者は発注ページに入り、発注を閲覧し、承認待ちの発注を承認または却下できます。\n権限と割り当てを変更できるのはアプリケーション管理者だけです。\nアプリケーションの既存の権限機能を使い、管理者が後から権限を調整したり担当者を割り当てたりできるようにしてください。',
          },
          dataScopes: {
            label: 'データ範囲',
            text: '購買申請者が自分の発注だけを閲覧できるようにし、発注の申請者フィールドで所有者を判定してください。\n発注審査者はすべての発注を閲覧し、承認待ちの発注を処理できます。\n管理者は各職務の権限セットで、発注の閲覧範囲を調整できます。',
          },
          restrictions: {
            label: '制限ルール',
            text: 'Bob は一時的に発注の確認を手伝っており、閲覧できるのは金額 2,000 以下の発注だけです。\n既存の職務とデータ範囲はそのままに、彼の「発注を閲覧」操作に金額の上限を追加してください。\nこの制限は、彼自身の発注と彼に共有された発注の両方に適用してください。\n管理者は金額を変更したりルールを削除したりできます。削除する前に、彼の閲覧範囲が広がる可能性があることを説明してください。',
          },
        },
      },
      workflow: {
        title: 'ワークフロー',
        description:
          '業務レコードをフェーズごとに進め、待機、タイムアウト、再試行、誰が何をしたかの履歴を扱います。',
        prompts: {
          stages: {
            label: 'フェーズ',
            text: '発注にプロセスを追加してください：承認待ち → 購買待ち → 入荷済み → 完了。\n審査者は承認または却下します。却下には理由が必須で、発注は申請者に差し戻され、修正して再提出されます。\n購買担当者が発注すると購買待ちになり、受領書付きで入荷を確認すると入荷済みに、申請者が確認すると完了になります。\n発注の詳細には現在のフェーズの操作だけを表示し、通常の編集ではフェーズを変更できないようにしてください。\nフェーズと必須情報はサーバーで確認し、他の人がすでに提出した結果を上書きしないでください。',
          },
          backgroundExport: {
            label: 'バックグラウンドエクスポート',
            text: '既存の発注を CSV にエクスポートする発注レポートページを追加してください。\n送信後、エクスポートは処理待ちとなり、バックグラウンドで生成され、ダウンロードリンク付きで完了します。\n現在のフェーズ、ファイル名、エクスポートした発注の件数、送信とシステム処理の記録を表示してください。\n生成に失敗した場合はルールに従って再試行し、最終的な失敗は担当者が対応できるよう残してください。再実行してもレポートファイルが重複して作成されないようにしてください。\nページを再読み込みしても進捗と結果を確認できるようにし、発注をエクスポートできるのは権限のある人だけにしてください。',
          },
          history: {
            label: '履歴',
            text: '発注の詳細に、現在のフェーズと処理履歴を表示してください。\n各記録には、操作した人、日時、操作、前後のフェーズ、却下理由や受領書を表示します。\n自動で実行された操作は、システムが実行したことを明示してください。\nページを再読み込みしても進捗と履歴を保持し、完了後にプロセス全体を振り返れるようにしてください。',
          },
        },
      },
      scheduler: {
        title: 'スケジュールタスク',
        description:
          '決まった時刻に業務処理を実行し、次回の実行と結果を確認できます。',
        prompts: {
          reminder: {
            label: '毎日のリマインダー',
            text: '既存の発注アプリケーションに「承認待ち発注のリマインダー」を追加してください。\n\n平日の毎朝 9:00（北京時間）に承認待ちの発注を検索し、審査者ごとにまとめて、各審査者にアプリ内通知を 1 件送信してください。\n通知には承認待ちの発注件数を含め、承認待ち発注の一覧へリンクしてください。承認待ちの発注がない場合は何も送信しません。\n管理者はスケジュールと実行記録を確認し、リマインダーを一時停止または再開できます。',
          },
          weeklyReport: {
            label: '週次レポート',
            text: '毎週月曜日の 8:00（北京時間）に先週の売上サマリーを生成し、営業マネージャーに通知してください。\n売上高、受注件数、地域別の合計を含めてください。管理者はタスクと実行記録を確認できます。',
          },
        },
      },
      notification: {
        title: '通知',
        description:
          '何かが起きたときに、アプリ内メッセージ、メール、グループのボットメッセージを送信します。',
        prompts: {
          inApp: {
            label: 'アプリ内メッセージ',
            text: '現在のアプリケーションに発注の承認を追加し、結果をアプリ内メッセージで申請者に通知してください。\n\n発注には、番号、名称、申請者、金額、承認ステータスがあります。\n申請者は自分の発注を閲覧できます。審査者は承認待ちの発注を閲覧し、承認または却下できます。既存の発注機能や承認機能があれば再利用してください。\n\n承認または却下の後、その発注の申請者だけにアプリ内メッセージを 1 件送信してください。\nタイトルには承認か却下かを示し、本文には発注番号、名称、承認結果を含めます。\nメッセージをクリックすると、該当する発注の詳細が開きます。\n承認待ちの間は送信しないでください。同じ承認結果については一度だけ通知します。\n通知に失敗しても、保存された承認結果には影響しません。',
          },
          email: {
            label: 'メール',
            text: 'アプリケーションで設定済みのメールチャネルを使い、既存の発注承認の通知にメールを追加してください。\n\n発注が承認または却下された後、申請者のアカウントのメールアドレスに結果を送信してください。\n件名には発注番号を、本文には発注の名称と結果を含めてください。\n既存のアプリ内メッセージは残してください。申請者にメールアドレスがない場合は、アプリ内メッセージだけを送信します。\nメールの送信に失敗しても、承認結果やアプリ内メッセージに影響しないようにしてください。',
          },
        },
      },
      mail: {
        title: 'メール',
        description:
          '個人のメールボックスを接続し、業務メールの閲覧、返信、送信を行います。',
        prompts: {
          providers: {
            label: 'メールプロバイダー',
            text: 'サーバー設定の mail.providers に、アプリケーション用の mailbox.org を設定してください：\n- IMAP 受信サーバー：imap.mailbox.org、ポート 993、SSL/TLS。\n- SMTP 送信サーバー：smtp.mailbox.org、ポート 465、SSL/TLS。\nユーザーはメールボックスアカウントのページで自分のメールアドレス、ユーザー名、パスワードを入力し、初回同期の開始日を選択します。メールボックスのパスワードは設定ファイルやソースコードに書かないでください。',
          },
          mailCenter: {
            label: 'メールセンター',
            text: 'メールはこのアプリケーションに組み込まれています。作り直したり別のプラグインをインストールしたりせず、再利用してください。\nメール機能が提供するメールワークスペースとメールボックスアカウントのページを使い、ナビゲーションに「メールセンター」と「メールボックスアカウント」のページを追加してください。\nユーザーは自分のメールボックスを接続し、受信メッセージを同期し、メッセージと添付ファイルを閲覧し、返信できます。返信では元の件名と会話の文脈を保ち、宛先は元の送信者にします。\n各ユーザーは自分が接続したメールボックスだけを扱います。',
          },
          correspondence: {
            label: '顧客とのメール',
            text: 'アプリケーションの組み込みのメール閲覧・作成コンポーネントを再利用して、顧客の詳細にやり取りのセクションを追加してください。\n送信者または受信者が現在の顧客の連絡先メールアドレスと一致するメッセージを表示します。営業担当は、自分が接続したメールボックスを使ってメッセージの閲覧、添付ファイルの表示、返信ができます。',
          },
        },
      },
      file: {
        title: 'ファイル',
        description:
          'ファイルをアップロードしてレコードに添付し、プレビューやダウンロードができます。',
        prompts: {
          attachments: {
            label: '添付ファイル',
            text: '既存の発注管理アプリケーションに、購買の添付ファイルを追加してください。\n\n発注の詳細に添付ファイルエリアを追加してください。各発注には、PDF、画像、DOCX を含む複数のファイルを添付できます。\nファイル名とサイズを表示し、添付ファイルのプレビュー、ダウンロード、削除の操作を用意してください。\nアップロード後、ユーザーが添付ファイルを現在の発注に保存できるようにし、発注を開き直しても表示されるようにしてください。\n発注にアクセスできる人は誰でも添付ファイルを閲覧・ダウンロードできます。申請者と審査者は添付ファイルを追加・削除できます。\n添付ファイルを削除しても現在の発注との紐付けを解除するだけで、ファイル自体は保持します。',
          },
          avatar: {
            label: 'アバター',
            text: '各社員にアバターを追加してください。社員 1 人につき画像は 1 枚です。\nアバターのアップロードと差し替えに対応し、社員の一覧と詳細に表示してください。\n差し替え後は新しいアバターを使い、ページを再読み込みしても表示されるようにしてください。',
          },
        },
      },
      i18n: {
        title: '言語',
        description:
          '画面の言語を切り替え、言語を追加し、既定の言語を設定します。',
        prompts: {
          addLanguage: {
            label: '言語を追加',
            text: 'アプリケーションにスペイン語を追加してください。画面とサーバーのメッセージを翻訳し、言語メニューにスペイン語を追加してください。',
          },
          defaultLanguage: {
            label: '既定の言語',
            text: '言語を選択していない人向けに、アプリケーションの既定の言語を簡体字中国語にしてください。言語メニューでは英語を引き続き選択できるようにしてください。',
          },
        },
      },
      theme: {
        title: 'テーマ',
        description:
          '色、フォント、密度を調整し、ライトとダークを切り替えます。',
        prompts: {
          changeTheme: {
            label: 'テーマを変更',
            text: '「コンパクト」テーマを更新してください：プライマリカラーを青にし、角の丸みを少し大きくします。現在のフォント、文字サイズ、コンパクトな余白はそのままにしてください。',
          },
          newTheme: {
            label: '新しいテーマ',
            text: '緑をプライマリカラーとし、柔らかな背景、ほどよく丸い角、控えめな影を持つ「フォレスト」テーマを作成してください。',
          },
        },
      },
    },
  },
  appearance: {
    title: '外観',
    mode: 'カラーモード',
    preset: 'テーマ',
    light: 'ライト',
    dark: 'ダーク',
    system: 'システム設定に従う',
    themes: {
      default: 'ゆったり',
      compact: 'コンパクト',
    },
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    close: '閉じる',
    save: '保存',
    cancel: 'キャンセル',
    confirm: '確定',
    language: '言語',
  },
  notices: {
    serverLocaleFallback:
      'サーバーはこの言語に対応していないため、サーバーからのメッセージは英語で表示されます。',
    languageChangeFailed:
      '言語を切り替えられませんでした。もう一度お試しください。',
  },
  account: {
    signOutFailed: 'ログアウトできませんでした。もう一度お試しください。',
    openMenu: 'アカウントメニューを開く',
    fallback: 'アカウント',
    signOut: 'ログアウト',
    signingOut: 'ログアウト中…',
  },
  navigation: {
    resources: 'リソース',
    home: 'ホーム',
    open: 'ナビゲーションを開く',
    close: 'ナビゲーションを閉じる',
    expand: 'ナビゲーションを展開',
    collapse: 'ナビゲーションを折りたたむ',
    toggle: 'ナビゲーションの展開／折りたたみ',
    label: 'アプリケーションのナビゲーション',
    description: 'このアプリケーションのページに移動します。',
    breadcrumb: 'パンくずリスト',
    breadcrumbMore: '中間の階層を表示',
    moreActions: 'その他の操作',
    back: '戻る',
    backTo: '{{label}} に戻る',
  },
  dataTable: {
    noResults: '結果がありません。',
    sortAscending: '昇順',
    sortDescending: '降順',
    sort: '並べ替え',
    sortBy: '並べ替えの基準',
    filters: 'フィルター',
    filtersApplied: 'フィルター · {{count}}',
    selectPage: 'このページをすべて選択',
    hideColumn: '非表示',
    view: '表示',
    toggleColumns: '列の表示切り替え',
    selectedCount: '{{total}} 行中 {{selected}} 行を選択中。',
    rowsPerPage: '1 ページあたりの行数',
    pageOf: '{{page}} / {{pageCount}} ページ',
    firstPage: '最初のページへ',
    previousPage: '前のページへ',
    nextPage: '次のページへ',
    lastPage: '最後のページへ',
    filter: '絞り込み',
    conditionField: '項目',
    conditionOp: '条件',
    conditionValue: '値',
    addCondition: '絞り込みを追加',
    removeCondition: '{{condition}} を削除',
    ops: {
      eq: '等しい',
      ne: '等しくない',
      contains: '含む',
      gte: '以上',
      lte: '以下',
      empty: '空',
      notEmpty: '空ではない',
    },
    resizeColumn: 'ドラッグで幅を変更、ダブルクリックで内容に合わせる',
  },
  datePicker: {
    placeholder: '日付を選択',
    rangePlaceholder: '期間を選択',
    clear: 'クリア',
  },
};

export default system;
