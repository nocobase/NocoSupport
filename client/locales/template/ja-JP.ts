import type { SystemResource } from '../system/en-US.js';

/**
 * The template's copy (`../system/en-US.ts`: the shell, the sign-in pages, shared components, the Settings pages and the
 * Database Explorer) in ja-JP. The template ships Japanese of its own since 3.0.0-beta.13; the application keeps this
 * file, whose wording its pages already use, and a template upgrade leaves it alone; one that adds keys to the English
 * fails the type check here until they are translated. Taken from NocoCRM's translation of the same template copy.
 */
const system: SystemResource = {
  databaseExplorer: {
    title: 'データベースエクスプローラー',
    description:
      'データベース接続、テーブル構造、インデックス、制約を読み取り専用で閲覧します。',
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
      '最初の {{count}} 件のテーブルのみ表示しています。検索対象はそのテーブルのみです。',
    truncated_other:
      '最初の {{count}} 件のテーブルのみ表示しています。検索対象はこれらのテーブルのみです。',
    partial_one:
      '{{count}} 件のテーブルで読み込みが停止しました。検索対象はそのテーブルのみです。',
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
    searchFields: 'フィールド名、タイトル、説明、型で検索',
    fieldCount_one: '{{count}} 件のフィールド',
    fieldCount_other: '{{count}} 件のフィールド',
    fieldsMatched_one: '{{total}} 件中 {{count}} 件のフィールドが一致',
    fieldsMatched_other: '{{total}} 件中 {{count}} 件のフィールドが一致',
    column: {
      field: 'フィールド',
      type: '型と属性',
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
      unresolvable:
        'このテーブルの保存済み定義がデータベースと一致しないため、表示できません。管理者に確認を依頼してください。',
      nameConflict:
        '接続の命名規則に合わないテーブル名、または規則適用後に同じ名前になる 2 つのテーブルがあるため、テーブルを一覧表示できません。テーブル名を変更するか、接続の命名設定を変更してください。',
      tableNameConflict:
        'このテーブルの名前は接続の命名規則に合わないか、規則適用後に別のテーブルと同じ名前になるため、詳細を表示できません。テーブル名を変更するか、接続の命名設定を変更してください。',
      readDenied:
        'データベースアカウントにこのスキーマを読み取る権限がありません',
      invalidRequest: 'データベースがこのリクエストを拒否しました',
      timeout: 'データベースが時間内に応答しませんでした',
    },
    hint: {
      noConnections:
        'config.yml の database.connections に接続を追加し、アプリを再起動してください。',
      noTables: 'このデータベースにテーブルを作成すると、ここに表示されます。',
      noFields: 'このテーブルにフィールドを追加すると、ここに表示されます。',
    },
    refresh: '更新',
    tableComment: 'コメント：',
    structureView: '構造ビュー',
    view: { logical: '論理定義', physical: '物理構造' },
    attribute: {
      default: 'デフォルト {{value}}',
      autoIncrement: '自動採番',
      unique: '一意',
      length: '長さ {{value}}',
      precision: '精度 {{value}}',
      values_one: '選択肢 {{count}} 件',
      values_other: '選択肢 {{count}} 件',
    },
    relation: {
      belongsTo: '多対一',
      hasOne: '一対一',
      hasMany: '一対多',
      belongsToMany: '多対多',
    },
    indexes: 'インデックス',
    constraints: '制約',
    itemCount_one: '{{count}} 件',
    itemCount_other: '{{count}} 件',
    index: { partial: '部分インデックス', valid: '有効', invalid: '無効' },
    sql: {
      viewDefinition: 'ビュー定義（読み取り専用 SQL）',
      copy: 'SQL をコピー',
      copied: 'SQL をコピーしました',
      copyFailed: 'SQL をコピーできませんでした',
      expand: 'すべて表示',
      collapse: '折りたたむ',
    },
    physical: {
      loading: '物理構造を読み込み中',
      columns: '物理列',
      foreignKeys: '物理外部キー',
      indexes: '物理インデックス',
      constraints: '一意制約とチェック制約',
      noDefault: 'デフォルトなし',
    },
    warning: {
      partial: '{{aspect}}の一部しか読み取れませんでした。',
      incomplete: '{{aspect}}の一部しか読み取れませんでした。',
      unsupported: 'このデータベースは{{aspect}}を提供しません。',
      jsonDefault:
        'JSON フィールドのデフォルト値が有効な JSON ではないため、データベースに書かれたとおりに表示しています。',
    },
    aspect: {
      columns: '列',
      primaryKey: '主キー',
      uniqueConstraints: '一意制約',
      indexes: 'インデックス',
      foreignKeys: '外部キー',
      checkConstraints: 'チェック制約',
      comments: 'コメント',
      viewDefinition: 'ビュー定義',
      unknown: '構造の一部',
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
    forbidden: 'アクセス権がありません',
    unauthenticated: 'セッションの有効期限が切れました',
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
      title: '既定のデータ範囲',
    },
    identityConflict:
      'このメールアドレスまたはユーザー名はすでに使用されています。',
    signInAgain: '再ログイン',
    title: 'システム設定',
    back: '戻る',
    navigation: '設定ナビゲーション',
    personal: {
      title: '個人設定',
      navigation: '個人設定ナビゲーション',
      empty: '個人設定はまだありません。',
      appearance: {
        title: '環境設定',
        description: 'インターフェース言語、カラーモード、テーマを選択します。',
        pageDescription:
          '自分用のインターフェース言語、カラーモード、テーマを選択します。変更はご自身のアカウントにのみ適用されます。',
        languageSection: '言語',
        language: 'インターフェース言語',
        appearanceSection: 'カラーモードとテーマ',
        preset: 'テーマ',
      },
    },
    home: {
      empty: '利用できる設定はまだありません。',
    },
    permissionManagementDescription:
      '各ロールが開けるページ、実行できる操作、閲覧できるデータを設定します。',
    users: 'ユーザー',
    roles: 'ロールと権限',
    newUser: '新規ユーザー',
    newRole: '新規ロール',
    editRole: 'ロールを編集',
    name: '名前',
    enabled: '有効',
    disabled: '無効',
    cancel: 'キャンセル',
    saving: '保存中…',
    confirm: '確認',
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
    access: 'アクセス',
    open: 'システム設定を開く',
    leave: 'システム設定を終了',
    search: '設定を検索',
    clearSearch: '検索をクリア',
    noMatches: '一致する設定がありません',
  },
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
  'auth.extensible': '拡張可能',
  'auth.extensibleDescription':
    '設定、拡張ポイント、プラグイン、または個別のソースの引き継ぎでカスタマイズできます。',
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
  'navigation.brandHome': '{{title}} ホーム',
  'routeOverlay.close': '閉じる',
  'routeOverlay.discardTitle': '変更を破棄しますか？',
  'routeOverlay.discardDescription': '変更は保存されておらず、失われます。',
  'routeOverlay.keepEditing': '編集を続ける',
  'routeOverlay.discard': '破棄',
  'status.deniedDescription': '{{label}} にアクセスする権限がありません。',
  'status.deniedPage': 'このページを開く権限がありません。',
  'status.routeFailedDescription':
    '{{packageName}} のルート {{label}} を読み込めませんでした。',
  shell: {
    basedOnTemplate: '{{name}} テンプレート v{{version}} ベース',
    brandPartnership: 'AI + <brand>NocoBase</brand>',
    buildReliableSystems: 'AI で開発。NocoBase の上に構築。',
  },
  home: {
    platform: 'AI + NocoBase で信頼できる業務システムを構築',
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
      'これらの機能はすぐに使え、エージェントが業務を構築するときにも再利用されます。',
    prompt: {
      copy: 'コピー',
      copiedShort: 'コピーしました',
      copied: 'プロンプトをコピーしました',
      copyFailed:
        'コピーできません。テキストを選択して手動でコピーしてください。',
    },
    capabilitiesDescriptionWithNotEnabled:
      'これらの機能はアプリケーションに含まれ、エージェントが開発時に再利用します。「未有効」と表示されたものはプリインストール済みです。開くと有効化の方法を確認できます。',
    notEnabled: '未有効',
    notEnabledLabel: '{{title}}、未有効。有効化の方法を見る',
    capabilities: {
      approvals: {
        title: '承認',
        description:
          '承認の申請と処理、記録の確認、バージョン管理された承認フローの管理を行います。',
      },
      auth: {
        title: '認証',
        description:
          'サインイン、サインアップ、パスワードのリセット、2 段階認証、企業向けシングルサインオン。',
      },
      authorization: {
        title: '権限',
        description:
          'どのページを開けるか、どの操作ができるか、どのデータを見られるかを制御します。',
      },
      workflow: {
        title: 'ワークフロー',
        description:
          '業務レコードを段階ごとに進め、待機、タイムアウト、再試行を処理します。',
      },
      scheduler: {
        title: 'スケジュールジョブ',
        description:
          '業務処理をスケジュールどおりに実行し、次回の実行時刻と結果を確認できます。',
      },
      notification: {
        title: '通知',
        description:
          '業務イベントの発生時に、受信トレイ、メール、チャットボットでメッセージを送信します。',
      },
      mail: {
        title: 'メール',
        description:
          'Gmail、Microsoft 365、IMAP のメールボックスを接続して、業務メールの閲覧、返信、送信ができます。',
      },
      file: {
        title: 'ファイルストレージ',
        description:
          '添付ファイルやアップロードしたファイルの保存先を選択します。',
      },
      agents: {
        title: 'AI エージェント',
        description:
          'アプリ内蔵のチャットアシスタント。スキルの追加、モデルの切り替え、利用量の集計ができます。',
      },
      knowledge: {
        title: 'ナレッジベース',
        description:
          'ドキュメントやチームのガイドラインを整理し、意味検索して、AI エージェントのコンテキストとして提供します。',
      },
      users: {
        title: 'ユーザー',
        description: 'メンバーを招待し、アカウントと部門を管理します。',
      },
      apiKeys: {
        title: 'API キー',
        description:
          '連携やスクリプト用のキーを発行し、いつでも確認・失効できます。',
      },
      databaseExplorer: {
        title: 'データベースエクスプローラー',
        description:
          'アプリケーションのデータベースのテーブル、フィールド、インデックス、制約を読み取り専用で閲覧します。',
      },
      appearance: {
        title: '外観と言語',
        description:
          'テーマ、ライト／ダークモード、インターフェース言語を切り替えます。',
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
    saveFailed: '設定を保存できませんでした。もう一度お試しください。',
  },
  app: {
    title: 'NocoSupport',
  },
  actions: {
    done: '完了',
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
    filtersApplied: 'フィルター ({{count}})',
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
  'network.offline': 'オフラインです。ネットワーク接続を確認してください。',
  'network.unstable':
    'ネットワーク接続が不安定なため、ページを自動更新できません。再接続しています…',
  'network.retry': '今すぐ再試行',
  'network.showMore': '通知全文を表示',
  'network.showLess': '折りたたむ',
  'navigation.contentFailed': 'このナビゲーションを読み込めません。',
};

export default system;
