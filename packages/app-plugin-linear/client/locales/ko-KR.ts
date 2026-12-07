import type { LinearResource } from './en-US.js';

const koKR: LinearResource = {
  connection: {
    title: 'Linear',
    description:
      '레코드가 팔로우할 수 있는 Linear 이슈: 각 이슈의 제목, 설명, 상태를 Linear에서 읽어 옵니다.',
  },
  capabilities: {
    issues: '이슈를 추적하고 팀에 새 이슈를 만듭니다.',
  },
  setup: {
    token:
      'Linear의 Settings › Account › Security & access에서 개인 API 키를 만듭니다:',
    settingsPage: 'Linear 보안 설정',
    webhook:
      'Linear의 Settings › API › Webhooks에서 이 애플리케이션 주소 뒤에 {{endpoint}}를 붙인 주소로 Issue 이벤트용 웹훅을 추가합니다.',
    secret:
      'Linear가 웹훅에 대해 표시하는 서명 시크릿을 복사합니다. 웹훅은 선택 사항이며, 없으면 몇 분마다 이슈를 다시 읽어 옵니다.',
    endpointLater: '저장 후 표시되는 주소',
    save: '여기에 키와 서명 시크릿을 입력하고 저장합니다. 테스트는 Linear에서 키를 확인합니다.',
  },
  form: {
    webhook:
      '설정하면 이슈의 변경이 몇 초 안에 반영되고, 설정하지 않으면 연결된 이슈를 몇 분마다 다시 읽어 옵니다.',
    token: 'API 키',
    tokenHint: '암호화되어 저장되며 다시 표시되지 않습니다.',
    webhookSecret: '웹훅 서명 시크릿',
    webhookSecretHint:
      'Linear가 웹훅용으로 생성하고 각 전송에 서명하는 데 사용하는 시크릿입니다.',
  },
};

export default koKR;
