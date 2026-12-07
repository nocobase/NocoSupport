import type { DiscordResource } from './en-US.js';

const koKR: DiscordResource = {
  messaging: {
    thread: '스레드',
  },
  connection: {
    title: 'Discord 봇',
    account: '봇',
    description:
      'Discord 봇: 사용자이 채널에서 봇을 멘션하면 봇이 연 스레드에서 대화합니다.',
    servers_one: '서버 {{count}}개',
    servers_other: '서버 {{count}}개',
  },
  capabilities: {
    messaging: '봇을 멘션한 메시지를 받고, 해당 스레드에서 답장합니다.',
    notifications: '서버의 채널에 알림을 게시합니다.',
  },
  webhook: {
    title: 'Discord Webhook',
    account: '웹훅',
    description: 'Discord 채널의 웹훅: 알림이 그 채널에 게시됩니다.',
    url: '웹훅 URL',
    setup: {
      open: "Discord에서 채널의 '채널 편집 › 연동 › 웹후크'를 여세요.",
      create: "'새 웹후크'를 누른 뒤 '웹후크 URL 복사'를 누르세요.",
      save: '여기에 붙여 넣고 저장하세요. 저장할 때 Discord에서 자동으로 확인합니다.',
    },
  },
  setup: {
    create: "Discord 개발자 포털에서 애플리케이션을 만들고, Bot 페이지에서 Reset Token을 선택해 토큰을 복사합니다.",
    portal: "Discord 개발자 포털",
    intent: "같은 페이지에서 Message Content Intent를 켭니다. 켜지 않으면 봇이 메시지를 읽지 못합니다.",
    save: "아래에 토큰을 입력하고 저장하세요. 저장할 때 Discord에서 확인합니다.",
    invite: "아래 초대 링크로 봇을 서버에 추가하세요.",
    notifications: "봇이 이미 서버에 있다면 알림을 게시할 채널에서 '메시지 보내기'와 '링크 첨부'를 허용하세요.",
  },
  form: {
    botToken: '봇 토큰',
    botTokenHint: '암호화되어 보관되며 다시 표시되지 않습니다.',
    staffRoles: '내부 구성원 역할',
    staffRolesHint: "역할 ID를 쉼표로 구분해 입력합니다. 이 역할 중 하나를 가진 사람은 내부 멤버로 간주되며, 비워 두면 모두 외부 사용자로 간주됩니다. Discord 설정에서 개발자 모드를 켜고 역할을 마우스 오른쪽 버튼으로 클릭하면 ID를 복사할 수 있습니다.",
    staffRolesInvalid: '역할 ID는 17~20자리 숫자입니다',
    servers: '참여 중인 서버',
    serversNone:
      '아직 참여한 서버가 없습니다. 아래 초대 링크로 봇을 추가하세요.',
    serversHint:
      '연결을 저장하거나 테스트할 때 갱신됩니다. 초대 링크로 봇을 서버에 추가하세요. 필요한 권한은 미리 선택되어 있습니다.',
    invite: '초대 링크',
    inviteHint:
      '이 링크로 봇을 서버에 추가하세요. 필요한 권한은 미리 선택되어 있습니다. 봇은 여러 서버에 참여할 수 있습니다.',
  },
};

export default koKR;
