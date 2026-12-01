import type { JiraResource } from './en-US.js';

const jaJP: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'レコードが追跡できる Jira Cloud の作業項目。要約、説明、ステータスは Jira から読み取ります。',
  },
  setup: {
    token:
      '接続が代理するアカウントで Atlassian にサインインし、API トークンを作成します：',
    tokensPage: 'Atlassian API トークン',
    webhook:
      'Jira の 設定 › システム › WebHooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を作成し、任意のシークレットを設定します。',
    events:
      '課題の作成・更新・削除イベントにチェックします。Webhook は任意で、なくても数分ごとに読み直します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'サイト、アカウントのメール、トークン、同じシークレットをここに入力して保存します。「テスト」で Jira にサインインします。',
  },
  form: {
    site: 'サイト',
    siteHint: 'Jira Cloud のサイト（例：acme.atlassian.net）。',
    email: 'アカウントのメール',
    emailHint: 'API トークンを持つアカウントのメールアドレス。',
    token: 'API トークン',
    tokenHint: '暗号化して保存され、再表示されません。',
    webhookSecret: 'Webhook シークレット',
    webhookSecretHint:
      'Jira が各配信に署名するシークレット。長いランダムな文字列を両方に入力します。',
  },
};

export default jaJP;
