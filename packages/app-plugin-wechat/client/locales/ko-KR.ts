import type { WechatResource } from './en-US.js';

const koKR: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'WeCom 자체 개발 앱을 통한 WeChat 고객 서비스: 고객이 WeChat에서 귀사의 계정으로 메시지를 보냅니다.',
    account: '기업',
    accounts_one: '고객 서비스 계정 {{count}}개',
    accounts_other: '고객 서비스 계정 {{count}}개',
  },
  capabilities: {
    messaging: '고객이 WeChat에서 계정으로 보낸 메시지를 받고 답장합니다.',
  },
  setup: {
    api: 'WeCom 관리 콘솔에서 앱 관리 → WeChat 고객 서비스 → API를 열고, 인터페이스를 호출할 자체 개발 앱을 선택한 다음 연결할 고객 서비스 계정을 그 앱에 맡깁니다.',
    console: 'WeCom 관리 콘솔',
    corpId: '내 회사 → 회사 정보 하단의 Corp ID를 복사합니다.',
    secret:
      '앱 관리 → 자체 개발에서 앱을 열고 Secret을 복사합니다. 앱의 공개 범위에 고객을 응대하는 동료가 포함되어야 합니다.',
    callback:
      '선택 사항: 앱의 메시지 수신 → API 수신 설정에서 Token과 EncodingAESKey를 생성해 여기에 입력합니다.',
    url: 'URL에는 애플리케이션이 WeCom용으로 제공하는 주소를 설정하세요. WeCom은 GET 요청으로 URL을 확인하는데, 아래 웹훅 주소는 이에 응답하지 않습니다.',
    ip: '이 서버의 공인 IP를 앱의 신뢰 IP에 등록하세요. 등록하지 않으면 호출이 60020 오류로 실패합니다.',
  },
  form: {
    webhook:
      '설정하면 고객의 새 메시지가 몇 초 안에 도착합니다. 설정하지 않으면 10분마다 가져옵니다.',
    corpId: 'Corp ID',
    appSecret: '앱 Secret',
    callbackToken: '콜백 Token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default koKR;
