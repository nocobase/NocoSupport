import type { FeishuResource } from './en-US.js';

const jaJP: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    description:
      'Feishu または Lark アプリのボット：顧客がグループでボットにメンションするか、トピックグループでトピックを始め、そのスレッドでやり取りします。',
  },
  setup: {
    create:
      '開発者コンソールでカスタムアプリを作成し、ボット機能を追加します：',
    console: '開発者コンソール',
    permissions:
      '「権限管理」で im:message.group_at_msg:readonly、im:message:send_as_bot、im:chat:readonly、im:message.group_msg、im:resource、im:message:readonly を追加します。',
    credentials:
      '「認証情報と基本情報」で App ID と App Secret をコピーします。',
    events:
      '「イベントとコールバック」でロングコネクションによる受信を選び、im.message.receive_v1、im.chat.member.bot.added_v1、im.chat.member.bot.deleted_v1、im.chat.disbanded_v1、im.chat.updated_v1 を追加してから、バージョンを公開します。',
    save: 'ここに App ID と App Secret を入力して保存し、「テスト」で Feishu に確認します。',
  },
  form: {
    domain: 'エディション',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark（国際版）',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: '暗号化して保存され、二度と表示されません。',
    longConnectionHint:
      'イベントはこのサーバーが開くロングコネクションで届くため、公開アドレスは不要です。',
  },
};

export default jaJP;
