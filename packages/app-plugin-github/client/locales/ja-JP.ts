import type { GithubResource } from './en-US.js';

const jaJP: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'トークンで GitHub アカウントに接続し、そのアカウントがアクセスできるリポジトリを使います。',
    repositories_one: '{{count}} 個のリポジトリ',
    repositories_other: '{{count}} 個のリポジトリ',
  },
  capabilities: {
    issues:
      'Issue の変化とコメントを追い、リポジトリに新しい Issue を作成します。',
    pullRequests: 'プルリクエストの変化とコメントを追います。',
    code: 'リポジトリのコード、ファイル、コミット、リリースを読み取ります（エージェント向けなど）。',
  },
  setup: {
    token:
      '{{page}}で、対象リポジトリ向けに fine-grained 個人アクセストークンを作成し、{{permissions}} を付与して、下の「トークン」に入力します。',
    tokensPage: 'GitHub のトークン設定',
    webhook:
      '（任意）各リポジトリの Settings › Webhooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を追加します。コンテンツタイプは application/json、シークレットは下の Webhook シークレットで生成してコピーし、「Let me select individual events」を選んで {{events}} にチェックします。',
    endpointLater: '保存後に表示されるアドレス',
    permissions: {
      issues: 'Issues の読み書き',
      pullRequests: 'Pull requests の読み取り',
      code: 'Contents の読み取り',
      metadata: 'Metadata の読み取り',
    },
    permissionsSeparator: '・',
  },
  form: {
    webhook:
      '設定すると Issue と PR の変更やコメントが数秒で届き、設定しない場合はリンク済みのものを数分ごとに読み直します。',
    token: 'トークン',
    webhookSecret: 'Webhook シークレット',
    repositories: 'アクセスできるリポジトリ',
    repositoriesNone:
      'トークンはまだどのリポジトリにもアクセスできません。トークン設定でリポジトリを選び、接続を保存またはテストしてください。',
    repositoriesHint:
      'トークンがアクセスできるリポジトリ（最大 100 件）。接続の保存時またはテスト時に更新されます。',
  },
};

export default jaJP;
