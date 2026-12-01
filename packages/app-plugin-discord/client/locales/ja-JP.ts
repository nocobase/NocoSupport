import type { DiscordResource } from './en-US.js';

const jaJP: DiscordResource = {
  connection: {
    title: 'Discord',
    description:
      'Discord ボット：顧客はチャンネルでボットにメンションし、ボットが開いたスレッドでやり取りします。',
  },
  setup: {
    create: 'Discord 開発者ポータルでアプリケーションを作成します：',
    portal: 'Discord 開発者ポータル',
    token:
      'Bot ページで「Reset Token」を選び、ボットのトークンをコピーします。',
    intent:
      '同じページの Privileged Gateway Intents で「Message Content Intent」をオンにします。オフのままだとボットはメッセージ本文を読めません。',
    save: 'トークンをここに入力して保存し、「テスト」で Discord に確認します。',
    invite:
      '保存してテストが通ったら、下の招待リンクを開いてボットをサーバーに追加します。',
  },
  form: {
    botToken: 'ボットトークン',
    botTokenHint: '暗号化して保存され、再表示されません。',
    staffRoles: '同僚のロール',
    staffRolesHint:
      'ロール ID をカンマ区切りで入力します。これらのロールを持つ人は社内の人として扱われます。空欄の場合は全員が顧客として扱われます。ID をコピーするには、Discord で開発者モードをオンにしてロールを右クリックします。',
    staffRolesInvalid: 'ロール ID は 17〜20 桁の数字です',
    invite: '招待リンク',
    inviteHint:
      '必要な権限付きでボットをサーバーに追加します。ボットは複数のサーバーに参加できます。',
  },
};

export default jaJP;
