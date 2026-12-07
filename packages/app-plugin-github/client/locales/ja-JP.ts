import type { GithubResource } from './en-US.js';

const jaJP: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      'トークンを通じた GitHub アカウントのアクセス権。レコードはその Issue と Pull Request を追跡でき、アプリはリポジトリのコード、リリース、ファイルを読み取れます。',
  },
  capabilities: {
    issues:
      'Issue の変化とコメントを追い、リポジトリに新しい Issue を作成します。',
    pullRequests: 'プルリクエストの変化とコメントを追います。',
    code: 'リポジトリのコード、ファイル、コミット、リリースを読み取ります（エージェント向けなど）。',
  },
  setup: {
    token:
      '対象リポジトリ向けに fine-grained 個人アクセストークンを作成し、{{permissions}} を付与します：',
    tokensPage: 'GitHub のトークン設定',
    webhook:
      '各リポジトリの Settings › Webhooks で、このアプリのアドレスに {{endpoint}} を付けた Webhook を追加します。コンテンツタイプは application/json、シークレットは下の Webhook シークレットで生成した値です。',
    events:
      '「Let me select individual events」を選び、{{events}} にチェックします。Webhook は任意で、なくても関連付けたものを数分ごとに読み直します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'トークンと同じシークレットをここに入力して保存します。保存時に GitHub でトークンを自動確認します。',
    saveToken:
      'ここにトークンを入力して保存します。保存時に GitHub でトークンと各機能に必要な権限を確認します。',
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
      '設定すると Issue と PR の変更が数秒で届き、設定しない場合はリンク済みのものを数分ごとに読み直します。',
    token: 'トークン',
    tokenHint: '暗号化して保存され、再表示されません。',
    webhookSecret: 'Webhook シークレット',
    webhookSecretHint:
      'GitHub が各配信に署名するシークレットで、両方に同じ値を入力します。ここで「生成」し、GitHub にコピーしてください。',
    repositories: 'アクセスできるリポジトリ',
    repositoriesNone:
      'トークンはまだどのリポジトリにもアクセスできません。トークン設定でリポジトリを選び、接続を保存またはテストしてください。',
    repositoriesHint:
      'トークンがアクセスできるリポジトリ（最大 100 件）。接続の保存時またはテスト時に更新されます。',
  },
};

export default jaJP;
