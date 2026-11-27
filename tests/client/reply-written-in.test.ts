import { expect, it } from 'vitest';

import {
  writtenIn,
  writtenLanguage,
} from '../../client/pages/support/tickets/detail/reply-language-data.js';

const TEAM_LANGUAGES = [
  'zh-CN',
  'zh-TW',
  'en',
  'ja',
  'ko',
  'ru',
  'es',
  'pt',
  'fr',
  'de',
  'vi',
  'id',
];

// Two support replies in each team language: a longer one and a short question.
const REPLIES: Record<string, readonly string[]> = {
  'zh-CN': [
    '我们正在排查导出失败的问题，今天会给您答复。',
    '收到，已经转给技术同事处理。',
  ],
  'zh-TW': [
    '我們正在排查這個問題，今天會給您回覆。',
    '收到，請問您使用的是哪個版本？',
  ],
  en: [
    'Thanks, we are looking into the export failure and will update you today.',
    'Could you send us a screenshot of the error?',
  ],
  ja: [
    'ご連絡ありがとうございます。現在調査しております。',
    'スクリーンショットを送っていただけますか。',
  ],
  ko: [
    '문의해 주셔서 감사합니다. 현재 확인 중입니다.',
    '오류 화면을 보내주시겠어요?',
  ],
  ru: [
    'Спасибо, мы изучаем проблему с экспортом и сообщим сегодня.',
    'Пришлите, пожалуйста, скриншот ошибки.',
  ],
  es: [
    'Gracias, estamos revisando el error de exportación y le avisaremos hoy.',
    '¿Podría enviarnos una captura de pantalla del error?',
  ],
  pt: [
    'Obrigado, estamos verificando a falha na exportação e retornaremos hoje.',
    'Você pode nos enviar uma captura de tela do erro?',
  ],
  fr: [
    'Merci, nous examinons l’échec de l’export et revenons vers vous aujourd’hui.',
    'Pourriez-vous nous envoyer une capture d’écran de l’erreur ?',
  ],
  de: [
    'Danke, wir prüfen den Fehler beim Export und melden uns heute.',
    'Können Sie uns bitte einen Screenshot des Fehlers schicken?',
  ],
  vi: [
    'Cảm ơn bạn, chúng tôi đang kiểm tra lỗi xuất dữ liệu và sẽ phản hồi hôm nay.',
    'Bạn có thể gửi cho chúng tôi ảnh chụp màn hình lỗi không?',
  ],
  id: [
    'Terima kasih, kami sedang memeriksa kegagalan ekspor dan akan mengabari hari ini.',
    'Bisakah Anda mengirimkan tangkapan layar kesalahannya?',
  ],
};

it('tells a reply in each team language as that language and no other, by its script or, in the Latin script, its words', () => {
  for (const [language, replies] of Object.entries(REPLIES))
    for (const reply of replies)
      expect({
        reply,
        readers: TEAM_LANGUAGES.filter((reader) => writtenIn(reply, reader)),
      }).toEqual({ reply, readers: [language] });
  // Regions do not matter: a reader of en-US reads English.
  expect(writtenIn(REPLIES.en![0]!, 'en-US')).toBe(true);
});

it('asks about a Latin-script reply too short to tell', () => {
  expect(writtenIn('OK, thanks', 'en')).toBe(false);
});

it('names the language a reply is written in, as its original is labelled, or nothing when it cannot tell', () => {
  expect(
    writtenLanguage(
      'Build passed and deployment 0b4828b8 (at 2ee72357) is queued. Waiting for it.',
    ),
  ).toBe('en');
  expect(writtenLanguage('构建已通过，部署已排队。')).toBe('zh-CN');
  expect(writtenLanguage('修正しました。')).toBe('ja-JP');
  // Too short to tell a Latin-script language: the writer's own is used instead.
  expect(writtenLanguage('Fixed')).toBeNull();
});
