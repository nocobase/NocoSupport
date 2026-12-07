import type { TeamsResource } from './en-US.js';

const koKR: TeamsResource = {
  connection: {
    title: 'Microsoft Teams',
    description:
      'Microsoft Teams의 Azure Bot: 사용자이 채널에서 봇을 멘션하고 해당 메시지의 스레드에서 대화합니다.',
    account: '봇',
    tenant: '테넌트 {{id}}',
  },
  capabilities: {
    messaging:
      '채널에서 봇을 멘션한 메시지를 받고, 해당 스레드에서 답장합니다.',
  },
  setup: {
    create: 'Azure portal에서 단일 테넌트 Azure Bot을 만듭니다:',
    portal: 'Azure portal',
    ids: '구성 페이지에서 Microsoft App ID와 App Tenant ID를 복사합니다.',
    secret: '암호 관리에서 클라이언트 암호를 추가하고 그 값을 복사합니다.',
    channel: '채널 페이지에서 Microsoft Teams를 추가합니다.',
    endpoint:
      '저장한 후 메시징 엔드포인트를 이 애플리케이션의 주소 뒤에 {{endpoint}}를 붙인 값으로 설정합니다.',
    endpointLater: '저장 후 표시되는 주소',
    save: '여기에 입력하고 저장한 뒤, 테스트로 봇이 Microsoft에 로그인되는지 확인합니다.',
  },
  form: {
    appId: 'Microsoft App ID',
    appIdHint: 'Azure Bot의 앱 등록입니다.',
    tenantId: '테넌트 ID',
    tenantIdHint:
      'Microsoft Entra 테넌트: 봇이 로그인하는 곳이며, 게스트가 아닌 구성원은 내부 직원으로 간주됩니다.',
    guidInvalid:
      'GUID 형식이어야 합니다(예: 00000000-0000-0000-0000-000000000000)',
    appSecret: '클라이언트 암호',
    appSecretHint: '암호화되어 보관되며 다시 표시되지 않습니다.',
    multiTenant: '이 봇은 다중 테넌트로 만들어졌습니다',
    multiTenantHint:
      'Azure는 새 봇에 더 이상 이 옵션을 제공하지 않습니다. 2025년 8월 이전에 만든 봇에서만 켜세요.',
  },
};

export default koKR;
