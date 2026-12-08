import type { StudioResource } from './en-US.js';

const koKR: StudioResource = {
  connection: {
    title: 'NocoBase Studio',
    description:
      '레코드가 팔로우할 수 있는 NocoBase Studio 이슈: Studio는 웹훅을 보내지 않으므로 각 이슈의 제목, 설명, 상태를 몇 분마다 Studio에서 읽어 옵니다.',
  },
  capabilities: {
    issues: '이슈를 추적하고 프로젝트에 새 이슈를 만듭니다.',
  },
  setup: {
    key: 'Studio의 설정 › API 키에서 API 키를 만듭니다. 개인 키는 해당 사용자로 이슈를 생성하며, 조직 키는 아래에 기본 소유자가 필요합니다.',
    server:
      'Studio 서버 주소를 애플리케이션 경로와 함께 입력합니다(예: studio.example.com/main).',
    owner:
      '선택 사항: 대상 사용자에게 같은 이메일의 Studio 계정이 없을 때 새 이슈를 소유할 Studio 사용자의 ID를 입력합니다. 비워 두면 키의 소유자가 소유합니다.',
    save: '저장합니다. 테스트는 서버에 키의 소유자를 확인합니다.',
  },
  form: {
    server: '서버 주소',
    serverInvalid: '서버 주소를 입력하세요(예: studio.example.com/main).',
    token: 'API 키',
    defaultOwner: '기본 소유자',
  },
};

export default koKR;
