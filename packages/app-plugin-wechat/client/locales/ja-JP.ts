import type { WechatResource } from './en-US.js';

const jaJP: WechatResource = {
  connection: {
    title: 'WeCom',
    description:
      'WeCom の自社アプリを通じた WeChat カスタマーサービス：顧客は WeChat であなたのアカウントにメッセージを送ります。',
    account: '企業',
    accounts_one: 'カスタマーサービスアカウント {{count}} 件',
    accounts_other: 'カスタマーサービスアカウント {{count}} 件',
  },
  capabilities: {
    messaging:
      '顧客が WeChat でアカウントに送ったメッセージを受け取り、返信します。',
  },
  setup: {
    api: 'WeCom 管理コンソールで「アプリ管理 → WeChat カスタマーサービス → API」を開き、API を呼び出せる自社アプリを選んで、接続するカスタマーサービスアカウントをそのアプリに任せます。',
    console: 'WeCom 管理コンソール',
    corpId: '「マイ企業 → 企業情報」の最下部にある Corp ID をコピーします。',
    secret:
      '「アプリ管理 → 自社」でアプリを開き、Secret をコピーします。公開範囲に顧客対応する同僚を含める必要があります。',
    callback:
      '任意：アプリの「メッセージ受信 → API 受信設定」で Token と EncodingAESKey を生成し、ここに入力します。',
    url: 'URL には、アプリケーションが WeCom 用に用意したアドレスを設定します。WeCom は GET リクエストで URL を確認しますが、下の Webhook アドレスはこれに応答しません。',
    ip: 'アプリの信頼できる IP にこのサーバーの公開 IP を登録してください。登録しないと 60020 で失敗します。',
  },
  form: {
    webhook:
      '設定すると、顧客の新しいメッセージが数秒で届きます。設定しない場合は 10 分ごとに取得します。',
    corpId: 'Corp ID',
    appSecret: 'アプリの Secret',
    callbackToken: 'コールバック Token',
    encodingAesKey: 'EncodingAESKey',
  },
};

export default jaJP;
