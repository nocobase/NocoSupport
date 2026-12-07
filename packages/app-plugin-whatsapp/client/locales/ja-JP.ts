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
      'WhatsApp › API Setup で電話番号 ID と WhatsApp ビジネスアカウント ID をコピーします。',
    token:
      'アカウントを管理しメッセージを送れる永続アクセストークンを持つシステムユーザーを作成します。',
    secret:
      'アプリ設定 › ベーシックでアプリシークレットをコピーします。各 Webhook 配信が Meta からのものか確認するために使います。',
    webhook:
      '確認トークンを決め、アプリが示すコールバック URL とそのトークンで messages を購読します。',
  },
  form: {
    phoneNumberId: '電話番号 ID',
    phoneNumberIdHint:
      'Meta での番号の ID で、電話番号そのものではありません。',
    wabaId: 'WhatsApp ビジネスアカウント ID',
    wabaIdHint:
      'メッセージテンプレートを読み込むアカウント。未入力ならテンプレートは同期されません。',
    accessToken: 'アクセストークン',
    accessTokenHint:
      'システムユーザーの永続トークン。暗号化して保存され、再表示されません。',
    appSecret: 'アプリシークレット',
    appSecretHint:
      '各 Webhook 配信の署名を検証します。暗号化して保存され、再表示されません。',
    verifyToken: '確認トークン',
    verifyTokenHint:
      'Meta が Webhook の URL を確認するときに提示するトークン。暗号化して保存されます。',
    number: '番号',
    numberHint: '前回のテストで Meta が示した名前と番号。',
  },
};

export default jaJP;
