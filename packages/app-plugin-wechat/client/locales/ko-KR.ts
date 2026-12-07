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
    api: 'WeCom 관리 콘솔에서 앱 관리 → WeChat 고객 서비스를 열고 API를 선택한 다음, 호출할 자체 개발 앱을 선택하고 연결할 계정을 바인딩합니다.',
    console: 'WeCom 관리 콘솔',
    corpId: '내 회사 → 회사 정보 하단의 Corp ID를 복사합니다.',
    secret:
      '앱 관리 → 자체 개발에서 앱을 열고 Secret을 복사합니다. 앱의 공개 범위에 고객을 응대하는 동료가 포함되어야 합니다.',
    callback:
      '앱의 메시지 수신 → API 수신 설정에서 Token과 EncodingAESKey를 생성해 여기에 입력하고, 아래 URL을 설정합니다.',
    ip: '이 서버의 공인 IP를 앱의 신뢰 IP에 등록하세요. 등록하지 않으면 호출이 60020 오류로 실패합니다.',
  },
  form: {
    corpId: 'Corp ID',
    appSecret: '앱 Secret',
    secretHint: '암호화되어 저장되며 다시 표시되지 않습니다.',
    callbackToken: '콜백 Token',
    encodingAesKey: 'EncodingAESKey',
    callbackHint: '앱의 API 수신 설정과 동일한 값이며, 암호화되어 저장됩니다.',
    callbackUrl: '콜백 URL',
    callbackUrlHint:
      '저장하면 WeCom이 /api/connections/{연결 ID}/webhook으로 POST 요청을 보냅니다. WeCom은 GET 요청으로도 주소를 확인하지만 이 페이지의 주소는 이에 응답하지 않습니다. WeCom을 연결하는 애플리케이션은 이 확인에 응답하는 자체 주소를 WeCom에 제공합니다.',
  },
};

export default koKR;
