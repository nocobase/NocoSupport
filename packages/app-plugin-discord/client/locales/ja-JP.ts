import type { DiscordResource } from './en-US.js';

const jaJP: DiscordResource = {
  messaging: {
    thread: 'スレッド',
  },
  connection: {
    title: 'Discord',
    account: 'ボット',
    description:
      'Discord ボット：ユーザーはチャンネルでボットにメンションし、ボットが開いたスレッドでやり取りします。',
  },
  setup: {
    create: 'Discord 開発者ポータルでアプリケーションを作成します：',
    portal: 'Discord 開発者ポータル',
    token:
      'Bot ページで「Reset Token」を選び、ボットのトークンをコピーします。',
    intent:
      '同じページの Privileged Gateway Intents で「Message Content Intent」をオンにします。オフのままだとボットはメッセージ本文を読めません。',
    save: 'トークンをここに入力して保存します。保存時に Discord に自動で確認します。',
    invite: 'テストが通ったら、下の招待リンクでボットをサーバーに追加します。',
    roleId:
      '内部メンバーのロールを入力するには、Discord の設定で開発者モードをオンにし、ロールを右クリックして ID をコピーします。',
  },
  form: {
    botToken: 'ボットトークン',
    botTokenHint: '暗号化して保存され、再表示されません。',
    staffRoles: '内部メンバーのロール',
    staffRolesHint:
      'ロール ID をカンマ区切りで入力します。これらのロールを持つ人は内部メンバーとして扱われます。空欄の場合は全員が外部の人として扱われます。',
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
