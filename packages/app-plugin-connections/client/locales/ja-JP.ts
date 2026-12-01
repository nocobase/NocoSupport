import type { ConnectionsResource } from './en-US.js';

const jaJP: ConnectionsResource = {
  navigation: {
    integrations: '連携',
    connections: '接続',
    connectionsDescription:
      '外部プラットフォームへの各接続の認証情報、状態、実行履歴',
  },
  page: {
    title: '接続',
    description:
      '外部プラットフォームへの各接続：動作状況、直近のエラー、実行内容。',
    add: '接続を追加',
    loading: '接続を読み込み中…',
    loadFailed: '接続を読み込めませんでした。',
    empty: '接続はまだありません。',
    platformMissing: 'プラットフォームのプラグインが未登録',
  },
  actions: {
    retry: '再試行',
    test: 'テスト',
    runs: '実行履歴',
    edit: '編集',
    delete: '削除',
    cancel: 'キャンセル',
    save: '保存',
    close: '閉じる',
  },
  columns: {
    name: '名前',
    platform: 'プラットフォーム',
    state: '状態',
    lastError: '直近のエラー',
    checkedAt: '確認日時',
    actions: '操作',
  },
  state: {
    disabled: '無効',
    ok: '正常',
    error: 'エラー',
    off: '未確認',
    pausedUntil: '{{time}} まで一時停止',
  },
  test: {
    succeeded: '接続は正常です。',
    failed: '接続テストに失敗しました。',
    skipped: '別の実行が進行中です。しばらくしてから再試行してください。',
  },
  form: {
    createTitle: '接続を追加',
    editTitle: '接続を編集',
    platform: 'プラットフォーム',
    choosePlatform: 'プラットフォームを選択',
    platformRequired: 'プラットフォームを選択してください。',
    name: '名前',
    nameRequired: '名前を入力してください。',
    enabled: '有効',
    noForm:
      'このプラットフォームのプラグインは設定フォームを提供していないため、名前と有効化のみ変更できます。',
    saved: '接続を保存しました。',
    saveFailed: '接続を保存できませんでした。',
    forbidden: '接続を変更する権限がありません。',
    invalidSettings: '一部の設定が無効です。',
    secretsNotConfigured:
      'サーバーにシークレットキー（SECRETS_KEYS）が設定されていないため、認証情報を保存できません。',
    secretUnavailable:
      '保存済みの認証情報を現在のキーで開けません。もう一度入力してください。',
  },
  secret: {
    set: '設定済み',
    notSet: '未設定',
    cleared: '削除予定',
    keepPlaceholder: '保存済み。空欄のままにすると維持されます。',
    clear: 'クリア',
    undoClear: '維持',
  },
  runs: {
    title: '{{name}} の実行履歴',
    description: '最近のテスト、同期、取得。30 日間保持されます。',
    loadFailed: '実行履歴を読み込めませんでした。',
    empty: 'まだ実行されていません。',
    kind: '種類',
    state: '状態',
    startedAt: '開始',
    detail: '結果',
    states: {
      running: '実行中',
      succeeded: '成功',
      failed: '失敗',
      skipped: 'スキップ',
    },
  },
  delete: {
    title: '{{name}} を削除しますか？',
    description:
      '接続、保存された認証情報、実行履歴、Webhook 受信箱が削除されます。元に戻せません。',
    done: '接続を削除しました。',
    failed: '接続を削除できませんでした。',
  },
};

export default jaJP;
