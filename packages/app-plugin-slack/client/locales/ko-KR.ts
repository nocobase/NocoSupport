import type { SlackResource } from './en-US.js';

const koKR: SlackResource = {
  messaging: {
    thread: '스레드',
  },
  connection: {
    title: 'Slack',
    account: '봇',
    description:
      'Socket Mode의 Slack 앱: 사용자가 채널에서 봇을 멘션하고 해당 메시지의 스레드에서 대화합니다.',
  },
  capabilities: {
    messaging: '봇을 멘션한 메시지를 받고, 해당 스레드에서 답장합니다.',
  },
  setup: {
    create: '매니페스트로 앱을 만들고 다음 내용을 붙여 넣습니다:',
    apps: 'Slack 앱',
    appToken:
      'Basic Information에서 connections:write 범위가 있는 앱 수준 토큰(xapp-로 시작)을 생성합니다.',
    install:
      '앱을 워크스페이스에 설치하고 Bot User OAuth Token(xoxb-로 시작)을 복사합니다.',
    save: '여기에 두 토큰을 입력하고 저장하세요. 저장할 때 Slack에서 자동으로 확인합니다.',
    invite: '봇을 사용할 각 채널에 봇을 초대합니다.',
  },
  form: {
    botToken: '봇 토큰',
    botTokenHint:
      'Bot User OAuth Token(xoxb-). 암호화되어 보관되며 다시 표시되지 않습니다.',
    appToken: '앱 수준 토큰',
    appTokenHint:
      'connections:write 포함(xapp-). 암호화되어 보관되며 다시 표시되지 않습니다.',
    channels: '참여 중인 채널',
    channelsNone:
      '아직 참여한 채널이 없습니다. 채널에서 /invite와 봇 이름을 입력해 초대한 뒤 연결을 저장하거나 테스트하세요.',
    channelsHint:
      '연결을 저장하거나 테스트할 때 업데이트됩니다. 채널에서 /invite와 봇 이름을 입력해 초대하세요.',
  },
};

export default koKR;
