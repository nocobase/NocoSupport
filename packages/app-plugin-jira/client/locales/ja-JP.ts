import type { JiraResource } from './en-US.js';

const jaJP: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      'レコードが追跡できる Jira Cloud の作業項目。要約、説明、ステータスは Jira から読み取ります。',
  },
  purposes: {
    issues: '作業項目',
  },
  capabilities: {
    issues: '作業項目の変化を追い、プロジェクトに新しい作業項目を作成します。',
  },
  setup: {
    token:
      '接続が代理するアカウントで Atlassian にサインインし、API トークンを作成します：',
    tokensPage: 'Atlassian API トークン',
    webhook:
      'Jira の 設定 › システム › WebHooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を作成し、下の Webhook シークレットで生成した値をシークレットに設定します。',
    events:
      '課題の作成・更新・削除イベントにチェックします。Webhook は任意で、なくても数分ごとに読み直します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'Jira Cloud のサイト（例：acme.atlassian.net）、アカウントのメール、トークン、同じシークレットをここに入力して保存します。「テスト」で Jira にサインインします。',
  },
  form: {
    webhook:
      '設定すると作業項目の変更が数秒で届き、設定しない場合はリンク済みのものを数分ごとに読み直します。',
    site: 'サイト',
    email: 'アカウントのメール',
    token: 'API トークン',
    webhookSecret: 'Webhook シークレット',
  },
};

export default jaJP;
