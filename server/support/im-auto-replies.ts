// What a group channel's bot says to customers by itself, kept per channel in each of the twelve languages a team can
// work in, as a mailbox's acknowledgement is: NocoSupport ships a text in each, a person may change any, and the
// customer is sent the one in their language as written, English when theirs is not known or is none of the twelve.

import type { DatabaseConnection } from '@nocobase/db';
import { z } from 'zod';

import {
  ACK_LANGUAGES,
  type AckLanguage,
  ackLanguageOf,
  type Acks,
  AckTexts,
} from './acknowledgements.js';

/**
 * The texts: a new ticket's acknowledgement (`{{number}}`), the word that a finished ticket recorded nothing, what someone
 * writing alone is told until they are recognised, the note under a reply whose files did not go (`{{count}}`), and on
 * Feishu the card asking whether a ticket waiting for the customer is solved: its question, its button, and what it
 * says once someone pressed it (`{{number}}`).
 */
export const IM_REPLY_TEXTS = [
  'ack',
  'finished',
  'unbound',
  'filesNotSent',
  'resolvePrompt',
  'resolveButton',
  'resolved',
] as const;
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
  finished: {
    'zh-CN':
      '这张工单已经结束，这条消息没有记录。如需继续，请 @我 发起新的工单。',
    'en-US':
      'This ticket is finished, so this message was not recorded. Mention me to open a new ticket.',
    'zh-TW':
      '這張工單已經結束，這則訊息沒有記錄。如需繼續，請 @我 建立新的工單。',
    'ja-JP':
      'このチケットはすでに終了しているため、このメッセージは記録されていません。続ける場合は、私をメンションして新しいチケットを作成してください。',
    'es-ES':
      'Este ticket ya está cerrado, así que este mensaje no se ha registrado. Mencióname para abrir un ticket nuevo.',
    'pt-BR':
      'Este chamado já foi encerrado, então esta mensagem não foi registrada. Mencione-me para abrir um novo chamado.',
    'fr-FR':
      'Ce ticket est terminé, ce message n’a donc pas été enregistré. Mentionnez-moi pour ouvrir un nouveau ticket.',
    'de-DE':
      'Dieses Ticket ist abgeschlossen, daher wurde diese Nachricht nicht erfasst. Erwähnen Sie mich, um ein neues Ticket zu eröffnen.',
    'vi-VN':
      'Phiếu hỗ trợ này đã kết thúc nên tin nhắn này không được ghi nhận. Hãy nhắc đến tôi để tạo phiếu mới.',
    'id-ID':
      'Tiket ini sudah selesai, jadi pesan ini tidak dicatat. Sebut saya untuk membuat tiket baru.',
    'ko-KR':
      '이 티켓은 이미 종료되어 이 메시지는 기록되지 않았습니다. 새 티켓을 만들려면 저를 멘션해 주세요.',
    'ru-RU':
      'Эта заявка уже закрыта, поэтому сообщение не сохранено. Упомяните меня, чтобы создать новую заявку.',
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
  resolvePrompt: {
    'zh-CN': '问题解决了吗？如果已经解决，点下面的按钮结束这张工单。',
    'en-US':
      'Is your issue solved? If it is, press the button below to close this ticket.',
    'zh-TW': '問題解決了嗎？如果已經解決，點下面的按鈕結束這張工單。',
    'ja-JP':
      '問題は解決しましたか？解決していれば、下のボタンを押してこのチケットを終了してください。',
    'es-ES':
      '¿Se ha resuelto tu problema? Si es así, pulsa el botón de abajo para cerrar este ticket.',
    'pt-BR':
      'Seu problema foi resolvido? Se sim, toque no botão abaixo para encerrar este chamado.',
    'fr-FR':
      'Votre problème est-il résolu ? Si oui, appuyez sur le bouton ci-dessous pour clore ce ticket.',
    'de-DE':
      'Ist Ihr Problem gelöst? Wenn ja, schließen Sie dieses Ticket mit der Schaltfläche unten.',
    'vi-VN':
      'Vấn đề của bạn đã được giải quyết chưa? Nếu rồi, hãy nhấn nút bên dưới để đóng phiếu này.',
    'id-ID':
      'Apakah masalah Anda sudah selesai? Jika ya, tekan tombol di bawah untuk menutup tiket ini.',
    'ko-KR':
      '문제가 해결되었나요? 해결되었다면 아래 버튼을 눌러 이 티켓을 종료해 주세요.',
    'ru-RU':
      'Ваш вопрос решён? Если да, нажмите кнопку ниже, чтобы закрыть заявку.',
  },
  resolveButton: {
    'zh-CN': '问题已解决',
    'en-US': 'It is solved',
    'zh-TW': '問題已解決',
    'ja-JP': '解決しました',
    'es-ES': 'Está resuelto',
    'pt-BR': 'Foi resolvido',
    'fr-FR': 'C’est résolu',
    'de-DE': 'Ist gelöst',
    'vi-VN': 'Đã giải quyết',
    'id-ID': 'Sudah selesai',
    'ko-KR': '해결되었습니다',
    'ru-RU': 'Решено',
  },
  resolved: {
    'zh-CN': '已确认解决，工单 #{{number}} 已结束。',
    'en-US': 'Confirmed solved. Ticket #{{number}} is closed.',
    'zh-TW': '已確認解決，工單 #{{number}} 已結束。',
    'ja-JP': '解決を確認しました。チケット #{{number}} は終了しました。',
    'es-ES': 'Resuelto. El ticket #{{number}} está cerrado.',
    'pt-BR': 'Resolvido. O chamado #{{number}} foi encerrado.',
    'fr-FR': 'Résolu. Le ticket #{{number}} est clos.',
    'de-DE': 'Als gelöst bestätigt. Ticket #{{number}} ist geschlossen.',
    'vi-VN': 'Đã xác nhận giải quyết. Phiếu #{{number}} đã đóng.',
    'id-ID': 'Dikonfirmasi selesai. Tiket #{{number}} sudah ditutup.',
    'ko-KR': '해결이 확인되었습니다. 티켓 #{{number}}이(가) 종료되었습니다.',
    'ru-RU': 'Решение подтверждено. Заявка #{{number}} закрыта.',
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

/** The kept texts, each one left out or emptied read as shipped. */
export function completeImReplies(stored: unknown): Record<ImReplyText, Acks> {
  const own = ImReplyTexts.safeParse(parse(stored) ?? {});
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
