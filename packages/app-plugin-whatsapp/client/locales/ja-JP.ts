import type { WhatsappResource } from './en-US.js';

const jaJP: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Meta の Cloud API 上の WhatsApp Business 番号：ユーザーがメッセージを送り、同じ番号で返信を受け取ります。',
    account: '電話番号',
  },
  capabilities: {
    messaging: 'この番号に届いたメッセージを受け取り、同じ番号から返信します。',
  },
  setup: {
    create:
      'Meta の開発者ダッシュボードでビジネスアプリを作成し、WhatsApp を追加します：',
    portal: 'Meta 開発者ダッシュボード',
    number:
      'WhatsApp › API Setup で電話番号 ID（電話番号そのものではありません）と WhatsApp ビジネスアカウント ID をコピーします。アカウント ID が未入力ならメッセージテンプレートは同期されません。',
    token:
      'アカウントを管理しメッセージを送れる永続アクセストークンを持つシステムユーザーを作成します。',
    secret:
      'アプリ設定 › ベーシックでアプリシークレットをコピーします。各 Webhook 配信が Meta からのものか確認するために使います。',
    webhook:
      '確認トークンを決め、アプリが示すコールバック URL とそのトークンで messages を購読します。',
  },
  form: {
    phoneNumberId: '電話番号 ID',
    wabaId: 'WhatsApp ビジネスアカウント ID',
    accessToken: 'アクセストークン',
    appSecret: 'アプリシークレット',
    verifyToken: '確認トークン',
    number: '番号',
  },
};

export default jaJP;
