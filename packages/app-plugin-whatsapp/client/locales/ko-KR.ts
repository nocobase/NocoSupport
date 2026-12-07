import type { WhatsappResource } from './en-US.js';

const koKR: WhatsappResource = {
  connection: {
    title: 'WhatsApp',
    description:
      'Meta Cloud API의 WhatsApp Business 번호: 사용자이 이 번호로 메시지를 보내고 같은 번호로 답변을 받습니다.',
    account: '번호',
  },
  capabilities: {
    messaging: '이 번호로 온 메시지를 받고, 같은 번호로 답장합니다.',
  },
  setup: {
    create:
      'Meta 개발자 대시보드에서 비즈니스 앱을 만들고 WhatsApp을 추가합니다:',
    portal: 'Meta 개발자 대시보드',
    number:
      'WhatsApp › API Setup에서 전화번호 ID와 WhatsApp 비즈니스 계정 ID를 복사합니다.',
    token:
      '계정을 관리하고 메시지를 보낼 수 있는 영구 액세스 토큰을 가진 시스템 사용자를 만듭니다.',
    secret:
      '앱 설정 › 기본 설정에서 앱 시크릿을 복사합니다. 각 웹훅 전송이 Meta에서 온 것인지 확인하는 데 사용됩니다.',
    webhook:
      '확인 토큰을 정한 다음, 애플리케이션이 제공하는 콜백 주소와 해당 토큰으로 웹훅의 messages를 구독합니다.',
  },
  form: {
    phoneNumberId: '전화번호 ID',
    phoneNumberIdHint: 'Meta에서의 번호 ID이며, 전화번호 자체가 아닙니다.',
    wabaId: 'WhatsApp 비즈니스 계정 ID',
    wabaIdHint:
      '메시지 템플릿을 읽어 오는 계정입니다. 비워 두면 템플릿이 복사되지 않습니다.',
    accessToken: '액세스 토큰',
    accessTokenHint:
      '시스템 사용자의 영구 토큰입니다. 암호화되어 저장되며 다시 표시되지 않습니다.',
    appSecret: '앱 시크릿',
    appSecretHint:
      '모든 웹훅 전송의 서명을 확인합니다. 암호화되어 저장되며 다시 표시되지 않습니다.',
    verifyToken: '확인 토큰',
    verifyTokenHint:
      'Meta가 웹훅 주소를 확인할 때 제시해야 하는 토큰입니다. 암호화되어 저장됩니다.',
    number: '번호',
    numberHint: '마지막 테스트에서 Meta가 표시한 이름입니다.',
  },
};

export default koKR;
