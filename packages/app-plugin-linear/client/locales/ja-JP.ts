import type { LinearResource } from './en-US.js';

const jaJP: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      'レコードが追跡できる Linear の Issue。タイトル、説明、状態は Linear から読み取ります。',
  },
  capabilities: {
    issues: 'Issue の変化を追い、チームに新しい Issue を作成します。',
  },
  setup: {
    token:
      'Linear の Settings › Account › Security & access で個人 API キーを作成します：',
    settingsPage: 'Linear のセキュリティ設定',
    webhook:
      'Linear の Settings › API › Webhooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を Issue イベントで追加します。',
    secret:
      'Linear が表示する署名シークレットをコピーします。Webhook は任意で、なくても数分ごとに読み直します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'キーと署名シークレットをここに入力して保存します。「テスト」で Linear にキーを確認します。',
  },
  form: {
    webhook:
      '設定すると Issue の変更が数秒で届き、設定しない場合はリンク済みのものを数分ごとに読み直します。',
    token: 'API キー',
    tokenHint: '暗号化して保存され、再表示されません。',
    webhookSecret: 'Webhook 署名シークレット',
    webhookSecretHint:
      'Linear が Webhook 用に作成し、各配信の署名に使うシークレット。',
  },
};

export default jaJP;
