import type { FeishuResource } from './en-US.js';

const koKR: FeishuResource = {
  connection: {
    title: 'Lark / Feishu',
    account: '봇',
    description:
      'Feishu 또는 Lark 앱의 봇: 사용자이 그룹에서 봇을 멘션하거나 토픽 그룹에서 토픽을 시작하고, 그 스레드에서 대화합니다.',
    groups_one: '그룹 {{count}}개',
    groups_other: '그룹 {{count}}개',
  },
  capabilities: {
    messaging:
      '그룹에서 봇을 멘션한 메시지를 받고, 해당 스레드에서 답장합니다.',
    notifications: '봇이 참여한 그룹에 알림 카드를 게시합니다.',
  },
  setup: {
    create: '개발자 콘솔에서 사용자 지정 앱을 만들고 봇 기능을 추가합니다:',
    console: '개발자 콘솔',
    permissions:
      '권한 관리에서 im:message.group_at_msg:readonly, im:message:send_as_bot, im:chat:readonly, im:message.group_msg, im:resource, im:message:readonly를 추가합니다.',
    credentials: '자격 증명 및 기본 정보에서 App ID와 App Secret을 복사합니다.',
    events:
      '이벤트 및 콜백에서 롱 커넥션으로 이벤트를 수신하도록 설정하고 im.message.receive_v1, im.chat.member.bot.added_v1, im.chat.member.bot.deleted_v1, im.chat.disbanded_v1, im.chat.updated_v1을 추가한 뒤 버전을 게시합니다.',
    save: '여기에 App ID와 App Secret을 입력하고 저장하세요. 저장할 때 Feishu에서 자동으로 확인합니다.',
  },
  form: {
    domain: '에디션',
    domains: {
      feishu: 'Feishu',
      lark: 'Lark(국제판)',
    },
    appId: 'App ID',
    appSecret: 'App Secret',
    appSecretHint: '암호화되어 보관되며 다시 표시되지 않습니다.',
    longConnectionHint:
      '이벤트는 이 서버가 여는 롱 커넥션으로 수신되므로 공개 주소가 필요하지 않습니다.',
    groups: '참여 중인 그룹',
    groupsNone:
      '아직 참여한 그룹이 없습니다. 그룹 설정의 봇에서 봇을 추가한 뒤 연결을 저장하거나 테스트하세요.',
    groupsHint:
      '연결을 저장하거나 테스트할 때 업데이트됩니다. 그룹 설정의 봇에서 봇을 그룹에 추가하세요.',
  },
};

export default koKR;
