// What a group channel's bot says to customers by itself, kept per channel in each of the twelve languages a team can
// work in, as a mailbox's acknowledgement is: NocoSupport ships a text in each, a person may change any, and the
// customer is sent the one in their language as written, English when theirs is not known or is none of the twelve.

import type { DatabaseConnection } from '@nocobase/db';
import { francAll } from 'franc-min';
import { z } from 'zod';

import {
  ACK_LANGUAGES,
  type AckLanguage,
  ackLanguageOf,
  type Acks,
  AckTexts,
} from './acknowledgements.js';

/**
 * The texts: a new ticket's acknowledgement (`{{number}}`), what someone writing alone is told until they are recognised,
 * and the note under a reply whose files did not go (`{{count}}`).
 */
export const IM_REPLY_TEXTS = ['ack', 'unbound', 'filesNotSent'] as const;
export type ImReplyText = (typeof IM_REPLY_TEXTS)[number];

/** Texts as given to be kept: any of the four, each in any of the twelve languages. */
export const ImReplyTexts = z.partialRecord(z.enum(IM_REPLY_TEXTS), AckTexts);

const SHIPPED: Record<ImReplyText, Acks> = {
  ack: {
    'zh-CN': '已收到，工单 #{{number}} 已创建。我们会在这里回复你。',
    'en-US': 'Received. Ticket #{{number}} is open, and we will reply here.',
    'zh-TW': '已收到，工單 #{{number}} 已建立。我們會在這裡回覆你。',
    'ja-JP':
      '受け付けました。チケット #{{number}} を作成しました。こちらで返信します。',
    'es-ES':
      'Recibido. Hemos abierto el ticket #{{number}} y te responderemos aquí.',
    'pt-BR': 'Recebido. Abrimos o chamado #{{number}} e responderemos aqui.',
    'fr-FR':
      'Bien reçu. Le ticket #{{number}} est ouvert ; nous vous répondrons ici.',
    'de-DE':
      'Erhalten. Ticket #{{number}} ist eröffnet, wir antworten Ihnen hier.',
    'vi-VN':
      'Đã nhận. Phiếu hỗ trợ #{{number}} đã được tạo, chúng tôi sẽ trả lời tại đây.',
    'id-ID':
      'Diterima. Tiket #{{number}} sudah dibuat, dan kami akan membalas di sini.',
    'ko-KR':
      '접수되었습니다. 티켓 #{{number}}이(가) 생성되었으며 여기에서 답변드리겠습니다.',
    'ru-RU': 'Получено. Заявка #{{number}} создана, мы ответим здесь.',
  },
  unbound: {
    'zh-CN': '已收到你的消息，我们确认后会尽快回复你。',
    'en-US':
      'We received your message and will get back to you once we have confirmed who you are.',
    'zh-TW': '已收到你的訊息，我們確認後會盡快回覆你。',
    'ja-JP': 'メッセージを受け取りました。確認でき次第、ご連絡します。',
    'es-ES':
      'Hemos recibido tu mensaje y te responderemos en cuanto confirmemos quién eres.',
    'pt-BR':
      'Recebemos sua mensagem e responderemos assim que confirmarmos quem você é.',
    'fr-FR':
      'Nous avons bien reçu votre message et vous répondrons dès que nous aurons confirmé votre identité.',
    'de-DE':
      'Wir haben Ihre Nachricht erhalten und melden uns, sobald wir bestätigt haben, wer Sie sind.',
    'vi-VN':
      'Chúng tôi đã nhận được tin nhắn của bạn và sẽ phản hồi ngay khi xác nhận được bạn là ai.',
    'id-ID':
      'Kami sudah menerima pesan Anda dan akan membalas setelah kami memastikan siapa Anda.',
    'ko-KR': '메시지를 받았습니다. 확인이 끝나는 대로 답변드리겠습니다.',
    'ru-RU':
      'Мы получили ваше сообщение и ответим, как только подтвердим, кто вы.',
  },
  filesNotSent: {
    'zh-CN': '（另有 {{count}} 个附件未随消息发送，请联系客服获取。）',
    'en-US':
      '({{count}} attachment(s) were not sent with this message; ask support for them.)',
    'zh-TW': '（另有 {{count}} 個附件未隨訊息傳送，請聯絡客服取得。）',
    'ja-JP':
      '（このメッセージでは添付ファイル {{count}} 件を送信できませんでした。サポートにお問い合わせください。）',
    'es-ES':
      '({{count}} archivo(s) adjunto(s) no se enviaron con este mensaje; pídeselos a soporte.)',
    'pt-BR':
      '({{count}} anexo(s) não foram enviados com esta mensagem; peça-os ao suporte.)',
    'fr-FR':
      '({{count}} pièce(s) jointe(s) n’ont pas été envoyées avec ce message ; demandez-les au support.)',
    'de-DE':
      '({{count}} Anhang/Anhänge wurde(n) nicht mit dieser Nachricht gesendet; bitte beim Support anfragen.)',
    'vi-VN':
      '({{count}} tệp đính kèm chưa được gửi cùng tin nhắn này; vui lòng liên hệ bộ phận hỗ trợ để nhận.)',
    'id-ID':
      '({{count}} lampiran tidak terkirim bersama pesan ini; mintalah kepada tim dukungan.)',
    'ko-KR':
      '(첨부 파일 {{count}}개가 이 메시지와 함께 전송되지 않았습니다. 지원팀에 요청해 주세요.)',
    'ru-RU':
      '(Вложений, не отправленных с этим сообщением: {{count}}. Запросите их у поддержки.)',
  },
};

/** The text NocoSupport ships for an automatic reply in a language. */
export function shippedImReply(
  text: ImReplyText,
  language: AckLanguage,
): string {
  return SHIPPED[text][language];
}

/** A channel's automatic replies: whether a new ticket is acknowledged, and every text in every language. */
export interface ImAutoReplies {
  readonly ackEnabled: boolean;
  readonly texts: Readonly<Record<ImReplyText, Acks>>;
}

const parse = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
};

/**
 * The kept texts, each one left out or emptied read as shipped. Texts no longer sent, kept before they were dropped,
 * are passed over.
 */
export function completeImReplies(stored: unknown): Record<ImReplyText, Acks> {
  const raw = parse(stored);
  const known =
    typeof raw === 'object' && raw !== null
      ? Object.fromEntries(
          Object.entries(raw).filter(([text]) =>
            (IM_REPLY_TEXTS as readonly string[]).includes(text),
          ),
        )
      : {};
  const own = ImReplyTexts.safeParse(known);
  const kept = own.success ? own.data : {};
  return Object.fromEntries(
    IM_REPLY_TEXTS.map((text) => [
      text,
      Object.fromEntries(
        ACK_LANGUAGES.map((language) => [
          language,
          kept[text]?.[language]?.trim() || SHIPPED[text][language],
        ]),
      ) as Acks,
    ]),
  ) as Record<ImReplyText, Acks>;
}

/** Only what differs from the shipped texts, to be kept: a text put back as shipped follows NocoSupport's again. */
export function ownImReplies(
  texts: z.infer<typeof ImReplyTexts>,
): z.infer<typeof ImReplyTexts> {
  const own: Partial<Record<ImReplyText, Partial<Acks>>> = {};
  for (const text of IM_REPLY_TEXTS)
    for (const language of ACK_LANGUAGES) {
      const value = texts[text]?.[language]?.trim();
      if (value && value !== SHIPPED[text][language])
        (own[text] ??= {})[language] = value;
    }
  return own;
}

export async function readImAutoReplies(
  connection: DatabaseConnection,
  provider: string,
): Promise<ImAutoReplies> {
  const row = await connection.query
    .selectFrom('supportImAutoReplies')
    .select(['ackEnabled', 'texts'])
    .where('provider', '=', provider)
    .executeTakeFirst();
  return {
    ackEnabled: row ? Boolean(row.ackEnabled) : true,
    texts: completeImReplies(row?.texts),
  };
}

/** A channel's automatic reply in a language, English when it is not known, with its `{{…}}` filled in. */
export async function imReply(
  connection: DatabaseConnection,
  provider: string,
  text: ImReplyText,
  language: AckLanguage | null,
  params: Readonly<Record<string, string | number>> = {},
): Promise<string> {
  const { texts } = await readImAutoReplies(connection, provider);
  return Object.entries(params).reduce<string>(
    (words, [name, value]) => words.replaceAll(`{{${name}}}`, String(value)),
    texts[text][language ?? 'en-US'],
  );
}

/** The language a ticket's customer reads, as far as the ticket already knows it: nothing is asked of a model here. */
export async function ticketLanguage(
  connection: DatabaseConnection,
  ticketId: string | null | undefined,
): Promise<AckLanguage | null> {
  if (!ticketId) return null;
  const ticket = await connection.query
    .selectFrom('tickets')
    .select('customerLanguage')
    .where('id', '=', ticketId)
    .executeTakeFirst();
  const tag = ticket?.customerLanguage;
  return ackLanguageOf(typeof tag === 'string' ? tag : null);
}

/**
 * The language some words are plainly in, by their script, for a reply that cannot wait for a model and has no ticket to
 * ask: Chinese (Traditional when it uses forms only Traditional has), Japanese, Korean or Russian; null for a Latin or
 * other script, which could be any of several.
 */
export function scriptLanguage(words: string): AckLanguage | null {
  if (/[぀-ヿ]/u.test(words)) return 'ja-JP';
  if (/[가-힯]/u.test(words)) return 'ko-KR';
  if (/[Ѐ-ӿ]/u.test(words)) return 'ru-RU';
  if (/\p{Script=Han}/u.test(words))
    return /[們這個說請問會對時沒還應該寫謝麼]/u.test(words)
      ? 'zh-TW'
      : 'zh-CN';
  return null;
}

/** The team languages written in the Latin script, as `franc-min` names them (ISO 639-3). */
const LATIN_LANGUAGES: Readonly<Record<string, AckLanguage>> = {
  eng: 'en-US',
  spa: 'es-ES',
  por: 'pt-BR',
  fra: 'fr-FR',
  deu: 'de-DE',
  vie: 'vi-VN',
  ind: 'id-ID',
};

/**
 * Each Latin-script language's commonest little words, kept to those no other of them shares (no `a`, `de`, `que`,
 * `no`, `do`, `la`, `es`…): a short message is told by these, where a letter-frequency model guesses (it took
 * "I have a new question" for French).
 */
const FUNCTION_WORDS: Readonly<Record<AckLanguage, ReadonlySet<string>>> =
  Object.fromEntries(
    Object.entries({
      'en-US':
        'i you we they he she the is are was were have has had and to of this that it its with for my our your not cannot can how what when why where please since after there from be been will would does did don doesn didn hello hi thanks thank help any some',
      'fr-FR':
        'je nous vous le les est sont et pour avec ne pas une du dans sur mais ce cette il elle ai avons avez peux puis ça qui au aux bonjour merci depuis mon ma mes quand comment pourquoi votre notre très aussi',
      'es-ES':
        'el los las está están y con pero una del hola gracias tengo tenemos puedo cuando cómo qué desde mi mis esto hay muy también al lo su sus usted nuestro funciona',
      'pt-BR':
        'o os é não com uma um dos das na em eu nós você vocês olá obrigado obrigada tenho temos posso quando isso isto também já ao seu sua mas muito meu minha funciona',
      'de-DE':
        'ich wir sie der das ist sind und nicht mit für auf ein eine einen dem den zu von bei seit hallo danke bitte habe haben kann können wenn wie warum mein meine unser auch noch schon funktioniert',
      'id-ID':
        'saya kami kita anda yang dan tidak dengan untuk ini itu ada ke dari bisa sudah belum apa bagaimana kenapa mengapa halo terima kasih tolong mohon karena sejak akan juga pada atau dalam aku kamu',
      'vi-VN':
        'tôi chúng của và là có không được này cho với các những một bạn xin chào cảm ơn khi đã đang sẽ thì',
    }).map(([language, words]) => [language, new Set(words.split(' '))]),
  ) as unknown as Readonly<Record<AckLanguage, ReadonlySet<string>>>;

/** Letters only one of them writes: Vietnamese's own vowels and đ, ñ, ã and õ, ß and the German umlauts, œ. */
const OWN_LETTERS: readonly (readonly [RegExp, AckLanguage])[] = [
  [/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/u, 'vi-VN'],
  [/[ñ¿¡]/u, 'es-ES'],
  [/[ãõ]/u, 'pt-BR'],
  [/[ßäöü]/u, 'de-DE'],
  [/[œùûîë]/u, 'fr-FR'],
];

/** Below this many characters a letter-frequency guess is not trusted. */
const FRANC_MIN_LENGTH = 80;
/** How far the runner-up's score must fall below the best one's (1) for a letter-frequency guess to be trusted. */
const FRANC_MAX_RUNNER_UP = 0.9;

/**
 * The Latin-script language some words are in by their little words and own letters, when one clearly leads: at least
 * two signs and twice as many as any other has, or in a sentence of three words or more, the only sign there is.
 */
function latinByWords(words: string): AckLanguage | null {
  const lower = words.toLowerCase();
  const scores = new Map<AckLanguage, number>();
  const add = (language: AckLanguage, by: number): void => {
    scores.set(language, (scores.get(language) ?? 0) + by);
  };
  for (const [letters, language] of OWN_LETTERS)
    if (letters.test(lower)) add(language, 2);
  const tokens = lower.match(/\p{L}+/gu) ?? [];
  for (const token of tokens)
    for (const [language, set] of Object.entries(FUNCTION_WORDS) as [
      AckLanguage,
      ReadonlySet<string>,
    ][])
      if (set.has(token)) add(language, 1);
  const [best, runnerUp] = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!best) return null;
  if (best[1] < 2) return !runnerUp && tokens.length >= 3 ? best[0] : null;
  return !runnerUp || best[1] >= runnerUp[1] * 2 ? best[0] : null;
}

/**
 * The language some words are in, told here with no model: by their script; for a Latin-script language by its little
 * words and own letters, or else by letter frequency once the text is long and one language clearly leads. Null when it
 * cannot be told, for a wrong language is worse than none. What a translation finds is surer and stands over it.
 */
export function wordsLanguage(words: string): AckLanguage | null {
  const script = scriptLanguage(words);
  if (script) return script;
  const byWords = latinByWords(words);
  if (byWords) return byWords;
  const [best, runnerUp] = francAll(words, {
    only: Object.keys(LATIN_LANGUAGES),
    minLength: FRANC_MIN_LENGTH,
  });
  if (!best || !(best[0] in LATIN_LANGUAGES)) return null;
  if (runnerUp && runnerUp[1] > FRANC_MAX_RUNNER_UP) return null;
  return LATIN_LANGUAGES[best[0]] ?? null;
}
