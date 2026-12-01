import type { GithubResource } from './en-US.js';

const jaJP: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'レコードが追跡できる GitHub の Issue と Pull Request。タイトル、説明、状態は GitHub から読み取ります。',
  },
  setup: {
    token:
      '対象リポジトリで Issues の読み書き（コードを読むには Contents の読み取りも）を持つ fine-grained 個人アクセストークンを作成します：',
    tokensPage: 'GitHub のトークン設定',
    webhook:
      '各リポジトリの Settings › Webhooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を追加します。コンテンツタイプは application/json、シークレットは任意の値です。',
    events:
      '「Let me select individual events」を選び、Issues と Pull requests にチェックします。Webhook は任意で、なくても数分ごとに読み直します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'トークンと同じシークレットをここに入力して保存します。「テスト」で GitHub にトークンを確認します。',
  },
  form: {
    token: 'トークン',
    tokenHint: '暗号化して保存され、再表示されません。',
    webhookSecret: 'Webhook シークレット',
    webhookSecretHint:
      'GitHub が各配信に署名するシークレット。長いランダムな文字列を両方に入力します。',
  },
};

export default jaJP;
