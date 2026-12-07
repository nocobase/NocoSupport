import type { JiraResource } from './en-US.js';

const koKR: JiraResource = {
  connection: {
    title: 'Jira',
    description:
      '레코드가 팔로우할 수 있는 Jira Cloud 작업 항목: 각 항목의 요약, 설명, 상태를 Jira에서 읽어 옵니다.',
  },
  capabilities: {
    issues: '작업 항목을 추적하고 프로젝트에 새 작업 항목을 만듭니다.',
  },
  setup: {
    token:
      '연결이 대신 작업할 계정으로 Atlassian에 로그인하고 API 토큰을 만듭니다:',
    tokensPage: 'Atlassian API 토큰',
    webhook:
      'Jira의 설정 › 시스템 › WebHooks에서 이 애플리케이션 주소 뒤에 {{endpoint}}를 붙인 주소로 웹훅을 만들고, 아래 웹훅 시크릿에서 생성한 값을 시크릿으로 지정합니다.',
    events:
      '이슈 생성, 업데이트, 삭제 이벤트를 선택합니다. 웹훅은 선택 사항이며, 없으면 몇 분마다 작업 항목을 다시 읽어 옵니다.',
    endpointLater: '저장 후 표시되는 주소',
    save: '여기에 사이트, 계정 이메일, 토큰, 동일한 시크릿을 입력하고 저장합니다. 테스트는 Jira에 로그인해 봅니다.',
  },
  form: {
    webhook:
      '설정하면 작업 항목의 변경이 몇 초 안에 반영되고, 설정하지 않으면 연결된 항목을 몇 분마다 다시 읽어 옵니다.',
    site: '사이트',
    siteHint: 'Jira Cloud 사이트입니다(예: acme.atlassian.net).',
    email: '계정 이메일',
    emailHint: 'API 토큰이 속한 계정의 이메일입니다.',
    token: 'API 토큰',
    tokenHint: '암호화되어 저장되며 다시 표시되지 않습니다.',
    webhookSecret: '웹훅 시크릿',
    webhookSecretHint:
      'Jira가 각 전송에 서명할 때 쓰는 시크릿으로, 양쪽에 같은 값을 입력합니다. 여기서 생성한 뒤 Jira에 복사하세요.',
  },
};

export default koKR;
