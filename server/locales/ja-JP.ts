// Japanese server-side copy of the application.
import type { AppServerResource } from './en-US.js';

const jaJP: AppServerResource = {
  scheduler: {
    prune: {
      title: '送信記録の整理',
      description: '重複送信を防ぐための期限切れの記録を削除します。',
    },
    reminders: {
      title: 'サポートのリマインダー',
      description:
        '5 分ごとに実行します。SLA の警告と違反をチケットの担当者に、24 時間以内に期限を迎えるタスクをタスクの担当者に、30 日以内に終了するサービスを会社の担当者に、それぞれ 1 回だけ知らせます。送信に失敗した受信箱の通知を再試行し、チャンネル通知ルールに従って SLA 違反と未割り当てのチケットをチャットチャンネルに投稿します。',
    },
    fileCleanup: {
      title: '添付ファイルのクリーンアップ',
      description:
        '1 時間ごとに実行します。アップロードから 24 時間以内に添付されなかったファイルを、ストレージ上の実体も含めて削除します。',
    },
    knowledgeSync: {
      title: '外部ドキュメントの同期',
      description:
        '1 時間ごとに実行します。毎日または毎週の同期時刻を迎えた外部ドキュメントのソースを読み込み直し、そのページをヘルプ記事として保存します。',
    },
  },
  accounts: {
    chatServiceAccount:
      'このチャットチャネルのサービスアカウントは削除できません。再接続時に同じアカウントを使えるように、切断後も保持されます。',
  },
  mail: {
    providerUnavailable: '選択したメールサービスは未設定か無効になっています。',
  },
  inbox: {
    ticketReplyUndelivered: {
      title: '{{label}} の返信が顧客に届きませんでした',
      body: '{{title}}',
    },
    taskSyncFailed: {
      title: 'タスクが連携先の Issue を見失いました',
      body: '{{title}}',
    },
    agentHandoff: {
      title: 'エージェントが {{label}} の引き継ぎを提案しています',
      body: '{{title}}',
    },
    knowledgeSyncFailed: {
      title: '{{label}} の外部ドキュメントを同期できませんでした',
      body: '{{error}}',
    },
    channelGroupUnbound: {
      title: 'グループ {{label}} は会社への紐付け待ちです',
      body: 'グループでボットがメンションされました。紐付けると、メッセージがチケットになります。',
    },
    agentRunFailed: {
      title: 'エージェントが {{label}} を処理できませんでした',
      body: '{{title}}',
    },
    ticketAssigned: {
      title: '{{actor}} が {{label}} をあなたに割り当てました',
      body: '{{title}}',
    },
    taskAssigned: {
      title: '{{actor}} がタスクをあなたに割り当てました',
      body: '{{title}}',
    },
    taskMentioned: {
      title: '{{actor}} がタスクのコメントであなたをメンションしました',
      body: '{{title}}',
    },
    ticketCustomerMessage: {
      title: '{{label}} に顧客から新しいメッセージ',
      body: '{{customer}}：{{excerpt}}',
    },
    ticketCustomerSilent: {
      title: '{{label}}：顧客から {{days}} 日間返信がありません',
      body: '{{title}}',
    },
    ticketTaskCompleted: {
      title: '{{actor}} が {{label}} のタスク「{{task}}」を完了しました',
      body: '{{title}}',
    },
    ticketSlaWarning: {
      title: '{{label}}：{{timer}}の期限が近づいています',
      body: '{{title}}',
    },
    ticketSlaBreached: {
      title: '{{label}}：{{timer}}の期限を過ぎています',
      body: '{{title}}',
    },
    approvalRequested: {
      title: '{{actor}} が {{label}} の判断を依頼しています',
      body: '{{item}}',
    },
    approvalDecided: {
      title: '{{label}} が{{outcome}}されました',
      body: '{{item}} · {{actor}}',
    },
    approvalCommented: {
      title: '{{actor}} が {{label}} にコメントしました',
      body: '{{comment}}',
    },
    outcomes: { approved: '承認', rejected: '却下' },
    timers: {
      firstResponse: '初回応答',
      nextResponse: '次回応答',
      resolution: '解決',
    },
    approvalItems: {
      refund: '返金',
      discount: '値引き',
      extendService: 'サービス延長',
      outOfScope: '対象外の作業',
      other: 'その他',
    },
    someone: '誰か',
  },
  channelNotifications: {
    events: {
      ticketCreated: '新しいチケット',
      ticketSlaBreached: 'SLA 違反',
      ticketUnassigned: '未割り当て',
    },
    slaBreached: { content: '{{timer}}の期限を過ぎています（期限 {{dueAt}}）' },
    unassigned: {
      content: '作成から {{minutes}} 分経っても誰も担当していません',
    },
    timers: {
      firstResponse: '初回応答',
      nextResponse: '次回応答',
      resolution: '解決',
    },
    owner: '担当者：{{name}}',
    open: 'チケットを開く',
    noOwner: '担当者なし',
    unknownOwner: '不明',
    test: {
      open: '設定を開く',
      title: 'テスト通知',
      content: {
        ticketCreated: '新しいチケットがここに投稿されます。',
        ticketSlaBreached: 'SLA の期限を過ぎたチケットがここに投稿されます。',
        ticketUnassigned:
          '作成から {{minutes}} 分経っても誰も担当していないチケットがここに投稿されます。',
      },
    },
  },
};

export default jaJP;
