import type { GithubResource } from './en-US.js';

const koKR: GithubResource = {
  connection: {
    title: 'GitHub',
    description:
      '토큰으로 GitHub 계정을 연결하고, 그 계정이 접근할 수 있는 저장소를 사용합니다.',
    repositories_one: '저장소 {{count}}개',
    repositories_other: '저장소 {{count}}개',
  },
  capabilities: {
    issues: '이슈와 댓글을 추적하고 저장소에 새 이슈를 만듭니다.',
    pullRequests: '풀 리퀘스트와 댓글을 추적합니다.',
    code: '저장소의 코드, 파일, 커밋, 릴리스를 읽습니다(예: 에이전트용).',
  },
  setup: {
    token:
      '{{page}}에서 연결할 저장소에 대해 fine-grained 개인 액세스 토큰을 만들고 {{permissions}} 권한을 부여한 뒤 아래 토큰에 입력하세요.',
    tokensPage: 'GitHub 토큰 설정',
    webhook:
      '(선택) 각 저장소의 Settings › Webhooks에서 이 애플리케이션 주소 뒤에 {{endpoint}}를 붙인 주소로 Webhook을 추가하세요. 콘텐츠 유형은 application/json, 시크릿은 아래 Webhook 시크릿에서 생성해 복사하고, “Let me select individual events”를 선택해 {{events}}를 체크합니다.',
    endpointLater: '저장 후 표시되는 주소',
    permissions: {
      issues: 'Issues 읽기/쓰기',
      pullRequests: 'Pull requests 읽기',
      code: 'Contents 읽기',
      metadata: 'Metadata 읽기',
    },
    permissionsSeparator: ', ',
  },
  form: {
    webhook:
      '설정하면 이슈와 PR의 변경과 댓글이 몇 초 안에 반영되고, 설정하지 않으면 연결된 항목을 몇 분마다 다시 읽어 옵니다.',
    token: '토큰',
    webhookSecret: 'Webhook 시크릿',
    repositories: '접근 가능한 저장소',
    repositoriesNone:
      '토큰이 아직 어떤 저장소에도 접근할 수 없습니다. 토큰 설정에서 저장소를 선택한 뒤 연결을 저장하거나 테스트하세요.',
    repositoriesHint:
      '토큰이 접근할 수 있는 저장소(최대 100개)이며, 연결을 저장하거나 테스트할 때 업데이트됩니다.',
  },
};

export default koKR;
