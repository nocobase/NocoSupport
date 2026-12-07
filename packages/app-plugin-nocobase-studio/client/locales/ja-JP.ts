import type { StudioResource } from './en-US.js';

const jaJP: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      'レコードがフォローできる NocoBase Studio の Issue です。Studio は Webhook を送信しないため、各 Issue のタイトル、説明、状態は数分ごとに Studio から読み取られます。',
  },
  capabilities: {
    issues: 'Issue の変化を追い、プロジェクトに新しい Issue を作成します。',
  },
  setup: {
    key: 'Studio の Settings › API keys で API キーを作成します。個人のキーではその人として Issue を作成します。組織のキーでは下にデフォルトの担当者を指定する必要があります。',
    server:
      'Studio サーバーのアドレスをアプリケーションパス付きで入力します（例: studio.example.com/main）。',
    owner:
      '任意: Issue の対象者が同じメールアドレスの Studio アカウントを持っていない場合に、新しい Issue を担当する Studio ユーザーを指定します。',
    save: '保存します。「テスト」でキーが誰のものかをサーバーに確認します。',
  },
  form: {
    server: 'サーバーアドレス',
    serverHint:
      'オリジンとアプリケーションパス。Studio のページと API はこの下にあります。',
    serverInvalid:
      'サーバーのアドレスを入力してください（例: studio.example.com/main）。',
    token: 'API キー',
    tokenHint: '暗号化して保存され、再表示されることはありません。',
    defaultOwner: 'デフォルトの担当者',
    defaultOwnerHint:
      'Studio のユーザー ID。空の場合、新しい Issue はメールアドレスが一致する人が担当し、いなければキーの持ち主が担当します。',
  },
};

export default jaJP;
