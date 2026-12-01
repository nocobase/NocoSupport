import type { SlackResource } from './en-US.js';

const jaJP: SlackResource = {
  connection: {
    title: 'Slack',
    description:
      'Socket Mode の Slack アプリ：顧客がチャンネルでボットにメンションし、そのメッセージのスレッドでやり取りします。',
  },
  setup: {
    create: 'マニフェストからアプリを作成し、次の内容を貼り付けます：',
    apps: 'Slack アプリ',
    appToken:
      'Basic Information で connections:write スコープ付きのアプリレベルトークン（xapp- で始まる）を生成します。',
    install:
      'アプリをワークスペースにインストールし、Bot User OAuth Token（xoxb- で始まる）をコピーします。',
    save: '両方のトークンを入力して保存し、「テスト」で Slack に確認します。',
    invite: '顧客対応するチャンネルにボットを招待します。',
  },
  form: {
    botToken: 'ボットトークン',
    botTokenHint:
      'Bot User OAuth Token（xoxb-）。暗号化して保存され、再表示されません。',
    appToken: 'アプリレベルトークン',
    appTokenHint:
      'connections:write 付き（xapp-）。暗号化して保存され、再表示されません。',
    workspace: 'ワークスペース：{{name}}',
  },
};

export default jaJP;
