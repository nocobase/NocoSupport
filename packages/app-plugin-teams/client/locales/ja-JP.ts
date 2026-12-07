import type { TeamsResource } from './en-US.js';

const jaJP: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Microsoft Teams の Azure Bot：ユーザーはチャネルでボットにメンションし、そのメッセージのスレッドでやり取りします。',
    account: 'ボット',
    tenant: 'テナント {{id}}',
  },
  capabilities: {
    messaging:
      'チャネルでのボットへのメンションを受け取り、そのスレッドで返信します。',
  },
  setup: {
    create: 'Azure portal でシングルテナントの Azure Bot を作成します：',
    portal: 'Azure portal',
    ids: 'その「構成」ページで Microsoft App ID と App Tenant ID をコピーします。',
    secret:
      '「パスワードの管理」でクライアントシークレットを追加し、その値をコピーします。',
    channel: '「チャネル」ページで Microsoft Teams を追加します。',
    endpoint:
      '保存後、メッセージング エンドポイントをこのアプリのアドレスに {{endpoint}} を続けたものに設定します。',
    endpointLater: '保存後に表示されるアドレス',
    save: 'ここに入力して保存し、「テスト」で Microsoft へのサインインを確認します。',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'Azure Bot のアプリ登録です。',
    tenantId: 'テナント ID',
    tenantIdHint:
      'Microsoft Entra テナント：ボットがサインインする場所で、ゲスト以外のメンバーは自社の人として扱われます。',
    guidInvalid:
      'GUID を入力してください（例：00000000-0000-0000-0000-000000000000）',
    appSecret: 'クライアントシークレット',
    appSecretHint: '暗号化して保存され、再表示されません。',
    multiTenant: 'このボットはマルチテナントで作成されました',
    multiTenantHint:
      'Azure は新しいボットにはこれを提供していません。2025 年 8 月より前に作成したボットの場合のみオンにしてください。',
  },
};

export default jaJP;
