import type { SlackResource } from './en-US.js';

const jaJP: SlackResource = {
  messaging: {
    thread: 'スレッド',
  },
  connection: {
    title: 'Slack',
    account: 'ボット',
    description:
      'Socket Mode の Slack アプリ：ユーザーがチャンネルでボットにメンションし、そのメッセージのスレッドでやり取りします。',
  },
  capabilities: {
    messaging: 'ボットへのメンションを受け取り、そのスレッドで返信します。',
  },
  setup: {
    create: 'マニフェストからアプリを作成し、次の内容を貼り付けます：',
    apps: 'Slack アプリ',
    appToken:
      'Basic Information で connections:write スコープ付きのアプリレベルトークン（xapp- で始まる）を生成します。',
    install:
      'アプリをワークスペースにインストールし、Bot User OAuth Token（xoxb- で始まる）をコピーします。',
    save: '両方のトークンを入力して保存します。保存時に Slack に自動で確認します。',
    invite: 'ボットを使う各チャンネルに招待します。',
  },
  form: {
    botToken: 'ボットトークン',
    botTokenHint:
      'Bot User OAuth Token（xoxb-）。暗号化して保存され、再表示されません。',
    appToken: 'アプリレベルトークン',
    appTokenHint:
      'connections:write 付き（xapp-）。暗号化して保存され、再表示されません。',
    channels: '参加中のチャンネル',
    channelsNone:
      'まだどのチャンネルにも参加していません。チャンネルで /invite とボット名を入力して招待し、接続を保存またはテストしてください。',
    channelsHint:
      '接続の保存時またはテスト時に更新されます。チャンネルで /invite とボット名を入力して招待します。',
  },
};

export default jaJP;
