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
    create: 'Azure portal에서 단일 테넌트 Azure Bot을 만듭니다.',
    portal: 'Azure portal',
    ids: '구성 페이지에서 Microsoft App ID와 App Tenant ID를 복사합니다. 이 테넌트에서 게스트가 아닌 구성원은 내부 직원으로 간주됩니다.',
    secret: '암호 관리에서 클라이언트 암호를 추가하고 그 값을 복사합니다.',
    channel: '채널 페이지에서 Microsoft Teams를 추가합니다.',
    endpoint:
      '저장한 후 메시징 엔드포인트를 이 애플리케이션의 주소 뒤에 {{endpoint}}를 붙인 값으로 설정합니다.',
    endpointLater: '저장 후 표시되는 주소',
    save: '여기에 입력하고 저장한 뒤, 테스트로 봇이 Microsoft에 로그인되는지 확인합니다. 다중 테넌트는 2025년 8월 이전에 그렇게 만든 봇에서만 선택하세요.',
  },
  form: {
    appId: 'Microsoft App ID',
    tenantId: '테넌트 ID',
    guidInvalid:
      'GUID 형식이어야 합니다(예: 00000000-0000-0000-0000-000000000000)',
    appSecret: '클라이언트 암호',
    multiTenant: '이 봇은 다중 테넌트로 만들어졌습니다',
  },
};

export default koKR;
