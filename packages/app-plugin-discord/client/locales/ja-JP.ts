import type { DiscordResource } from './en-US.js';

const jaJP: DiscordResource = {
  messaging: {
    thread: 'スレッド',
  },
  connection: {
    title: 'Discord ボット',
    account: 'ボット',
    description:
      'Discord ボット：ユーザーはチャンネルでボットにメンションし、ボットが開いたスレッドでやり取りします。',
    servers_one: '{{count}} 個のサーバー',
    servers_other: '{{count}} 個のサーバー',
  },
  capabilities: {
    messaging: 'ボットへのメンションを受け取り、そのスレッドで返信します。',
    notifications: 'サーバーのチャンネルに通知を投稿します。',
  },
  webhook: {
    title: 'Discord Webhook',
    account: 'Webhook',
    description:
      'Discord チャンネルの Webhook：通知はそのチャンネルに投稿されます。',
    url: 'Webhook URL',
    setup: {
      open: 'Discord でチャンネルの「チャンネルの編集 › 連携サービス › ウェブフック」を開きます。',
      create:
        '「新しいウェブフック」を選び、「ウェブフックURLをコピー」を選びます。',
      save: 'ここに貼り付けて保存します。保存時に Discord に自動で確認します。',
    },
  },
  setup: {
    create: "Discord 開発者ポータルでアプリケーションを作成し、Bot ページで「Reset Token」を選んでトークンをコピーします。",
    portal: "Discord 開発者ポータル",
    intent: "同じページで「Message Content Intent」をオンにします。オフのままだとボットはメッセージを読めません。",
    save: "トークンを下に入力して保存します。保存時に Discord に確認します。",
    invite: "下の招待リンクでボットをサーバーに追加します。",
    notifications: "ボットがすでにサーバーにいる場合は、通知を投稿するチャンネルで「メッセージを送信」と「埋め込みリンク」を許可してください。",
  },
  form: {
    botToken: 'ボットトークン',
    botTokenHint: '暗号化して保存され、再表示されません。',
    staffRoles: '内部メンバーのロール',
    staffRolesHint: "ロール ID をカンマ区切りで入力します。これらのロールを持つ人は内部メンバーとして扱われます。空欄の場合は全員が外部の人として扱われます。ID は、Discord の設定で開発者モードをオンにしてロールを右クリックするとコピーできます。",
    staffRolesInvalid: 'ロール ID は 17〜20 桁の数字です',
    servers: '参加中のサーバー',
    serversNone:
      'まだどのサーバーにも参加していません。下の招待リンクでボットを追加してください。',
    serversHint:
      '接続の保存時またはテスト時に更新されます。招待リンクでボットをサーバーに追加できます。必要な権限はあらかじめ選択されています。',
    invite: '招待リンク',
    inviteHint:
      'このリンクでボットをサーバーに追加します。必要な権限はあらかじめ選択されています。ボットは複数のサーバーに参加できます。',
  },
};

export default jaJP;
