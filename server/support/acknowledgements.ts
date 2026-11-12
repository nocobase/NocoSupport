// A new ticket's acknowledgement, kept in each of the twelve languages a team can work in, so it goes to a customer in
// theirs as written, never translated as it is sent. NocoSupport ships a text in each; a person may change any, and may
// have the others translated again from the one they changed.

import { z } from 'zod';

import { sameLanguage } from './languages.js';

/** The languages an acknowledgement is kept in: the twelve the NocoBase Solutions are offered in, as the team's. */
export const ACK_LANGUAGES = [
  'zh-CN',
  'en-US',
  'zh-TW',
  'ja-JP',
  'es-ES',
  'pt-BR',
  'fr-FR',
  'de-DE',
  'vi-VN',
  'id-ID',
  'ko-KR',
  'ru-RU',
] as const;
export type AckLanguage = (typeof ACK_LANGUAGES)[number];
export type Acks = Record<AckLanguage, string>;

/** Texts as given to be kept: any of the twelve, `{{number}}` the ticket's number. */
export const AckTexts = z.partialRecord(
  z.enum(ACK_LANGUAGES),
  z.string().max(10000),
);

/** A mailbox's, answering mail; or the web form's, answering what was filled in there. */
export type AckKind = 'mail' | 'webForm';

interface Parts {
  readonly hello: string;
  readonly received: Record<AckKind, string>;
  readonly next: string;
  readonly automatic: string;
  readonly regards: string;
}

// The note that it is automatic sits above the sign-off, as a mail's last words are whose it is.
const PARTS: Record<AckLanguage, Parts> = {
  'zh-CN': {
    hello: '您好，',
    received: {
      mail: '感谢您联系我们。我们已收到您的邮件，并为此创建了工单 #{{number}}。',
      webForm:
        '感谢您联系我们。我们已收到您通过网页表单提交的请求，并为此创建了工单 #{{number}}。',
    },
    next: '我们会尽快处理，并通过邮件回复您。如需补充说明或附件，直接回复这封邮件即可，内容会加到同一个工单里。',
    automatic: '这是一封自动确认邮件。',
    regards: '此致\n支持团队',
  },
  'en-US': {
    hello: 'Hello,',
    received: {
      mail: 'Thank you for contacting us. We have received your message and opened ticket #{{number}} for it.',
      webForm:
        'Thank you for contacting us. We have received the request you sent through our web form and opened ticket #{{number}} for it.',
    },
    next: 'We will look into it and reply to you by email. To add details or attachments, reply to this email and they will be added to the same ticket.',
    automatic: 'This is an automatic confirmation.',
    regards: 'Best regards,\nSupport Team',
  },
  'zh-TW': {
    hello: '您好，',
    received: {
      mail: '感謝您與我們聯絡。我們已收到您的郵件，並為此建立了工單 #{{number}}。',
      webForm:
        '感謝您與我們聯絡。我們已收到您透過網頁表單提交的請求，並為此建立了工單 #{{number}}。',
    },
    next: '我們會盡快處理，並透過郵件回覆您。如需補充說明或附件，直接回覆這封郵件即可，內容會加到同一個工單中。',
    automatic: '這是一封自動確認郵件。',
    regards: '敬上\n支援團隊',
  },
  'ja-JP': {
    hello: 'お世話になっております。',
    received: {
      mail: 'お問い合わせいただきありがとうございます。メールを受け付け、チケット #{{number}} を作成しました。',
      webForm:
        'お問い合わせいただきありがとうございます。Web フォームからのご依頼を受け付け、チケット #{{number}} を作成しました。',
    },
    next: '内容を確認のうえ、メールでご返信いたします。補足やファイルを追加される場合は、このメールにご返信ください。同じチケットに追加されます。',
    automatic: 'このメールは自動送信による受付確認です。',
    regards: 'よろしくお願いいたします。\nサポートチーム',
  },
  'es-ES': {
    hello: 'Hola:',
    received: {
      mail: 'Gracias por ponerse en contacto con nosotros. Hemos recibido su mensaje y hemos abierto la incidencia #{{number}}.',
      webForm:
        'Gracias por ponerse en contacto con nosotros. Hemos recibido la solicitud que envió a través de nuestro formulario web y hemos abierto la incidencia #{{number}}.',
    },
    next: 'La revisaremos y le responderemos por correo electrónico. Para añadir detalles o archivos adjuntos, responda a este correo y se añadirán a la misma incidencia.',
    automatic: 'Esta es una confirmación automática.',
    regards: 'Saludos cordiales,\nEquipo de soporte',
  },
  'pt-BR': {
    hello: 'Olá,',
    received: {
      mail: 'Obrigado por entrar em contato. Recebemos sua mensagem e abrimos o chamado #{{number}}.',
      webForm:
        'Obrigado por entrar em contato. Recebemos a solicitação que você enviou pelo nosso formulário web e abrimos o chamado #{{number}}.',
    },
    next: 'Vamos analisá-la e responder por e-mail. Para incluir detalhes ou anexos, responda a este e-mail e eles serão adicionados ao mesmo chamado.',
    automatic: 'Esta é uma confirmação automática.',
    regards: 'Atenciosamente,\nEquipe de suporte',
  },
  'fr-FR': {
    hello: 'Bonjour,',
    received: {
      mail: 'Merci de nous avoir contactés. Nous avons bien reçu votre message et ouvert le ticket #{{number}}.',
      webForm:
        'Merci de nous avoir contactés. Nous avons bien reçu la demande envoyée depuis notre formulaire web et ouvert le ticket #{{number}}.',
    },
    next: 'Nous allons l’examiner et vous répondre par e-mail. Pour ajouter des précisions ou des pièces jointes, répondez à cet e-mail : elles seront ajoutées au même ticket.',
    automatic: 'Ceci est une confirmation automatique.',
    regards: 'Cordialement,\nL’équipe support',
  },
  'de-DE': {
    hello: 'Guten Tag,',
    received: {
      mail: 'vielen Dank für Ihre Nachricht. Wir haben sie erhalten und das Ticket #{{number}} dafür angelegt.',
      webForm:
        'vielen Dank für Ihre Anfrage über unser Webformular. Wir haben sie erhalten und das Ticket #{{number}} dafür angelegt.',
    },
    next: 'Wir kümmern uns darum und antworten Ihnen per E-Mail. Für weitere Angaben oder Anhänge antworten Sie einfach auf diese E-Mail; sie werden demselben Ticket hinzugefügt.',
    automatic: 'Dies ist eine automatische Bestätigung.',
    regards: 'Mit freundlichen Grüßen\nIhr Support-Team',
  },
  'vi-VN': {
    hello: 'Xin chào,',
    received: {
      mail: 'Cảm ơn bạn đã liên hệ với chúng tôi. Chúng tôi đã nhận được thư của bạn và tạo phiếu hỗ trợ #{{number}}.',
      webForm:
        'Cảm ơn bạn đã liên hệ với chúng tôi. Chúng tôi đã nhận được yêu cầu bạn gửi qua biểu mẫu web và tạo phiếu hỗ trợ #{{number}}.',
    },
    next: 'Chúng tôi sẽ xem xét và trả lời bạn qua email. Để bổ sung thông tin hoặc tệp đính kèm, hãy trả lời email này; nội dung sẽ được thêm vào cùng phiếu hỗ trợ.',
    automatic: 'Đây là email xác nhận tự động.',
    regards: 'Trân trọng,\nĐội ngũ hỗ trợ',
  },
  'id-ID': {
    hello: 'Halo,',
    received: {
      mail: 'Terima kasih telah menghubungi kami. Kami telah menerima pesan Anda dan membuat tiket #{{number}}.',
      webForm:
        'Terima kasih telah menghubungi kami. Kami telah menerima permintaan yang Anda kirim melalui formulir web kami dan membuat tiket #{{number}}.',
    },
    next: 'Kami akan menindaklanjutinya dan membalas melalui email. Untuk menambahkan detail atau lampiran, balas email ini dan semuanya akan ditambahkan ke tiket yang sama.',
    automatic: 'Ini adalah konfirmasi otomatis.',
    regards: 'Salam hormat,\nTim Dukungan',
  },
  'ko-KR': {
    hello: '안녕하세요.',
    received: {
      mail: '문의해 주셔서 감사합니다. 보내 주신 메일을 받았으며 티켓 #{{number}}을(를) 생성했습니다.',
      webForm:
        '문의해 주셔서 감사합니다. 웹 양식으로 보내 주신 요청을 받았으며 티켓 #{{number}}을(를) 생성했습니다.',
    },
    next: '내용을 확인한 후 이메일로 답변드리겠습니다. 추가 내용이나 첨부 파일이 있으면 이 메일에 회신해 주세요. 같은 티켓에 추가됩니다.',
    automatic: '이 메일은 자동으로 발송된 접수 확인입니다.',
    regards: '감사합니다.\n지원팀 드림',
  },
  'ru-RU': {
    hello: 'Здравствуйте!',
    received: {
      mail: 'Спасибо, что обратились к нам. Мы получили ваше сообщение и создали заявку #{{number}}.',
      webForm:
        'Спасибо, что обратились к нам. Мы получили запрос, отправленный через веб-форму, и создали заявку #{{number}}.',
    },
    next: 'Мы рассмотрим её и ответим вам по электронной почте. Чтобы добавить подробности или вложения, ответьте на это письмо — они будут добавлены в ту же заявку.',
    automatic: 'Это автоматическое подтверждение.',
    regards: 'С уважением,\nСлужба поддержки',
  },
};

/** The text NocoSupport ships for an acknowledgement in a language. */
export function shippedAck(kind: AckKind, language: AckLanguage): string {
  const parts = PARTS[language];
  return [
    parts.hello,
    parts.received[kind],
    parts.next,
    parts.automatic,
    parts.regards,
  ].join('\n\n');
}

export const isAckLanguage = (value: string): value is AckLanguage =>
  (ACK_LANGUAGES as readonly string[]).includes(value);

/**
 * The texts as kept, each language a person left empty or never changed as shipped. A text from before they were kept
 * per language (`legacy`) stands for the language it is written in: Chinese when it holds Chinese characters, English
 * otherwise.
 */
export function completeAcks(
  kind: AckKind,
  stored: unknown,
  legacy?: string | null,
): Acks {
  const parsed: unknown =
    typeof stored === 'string' ? (JSON.parse(stored) as unknown) : stored;
  const kept =
    parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : {};
  const legacyText = legacy?.trim() ? legacy : null;
  const legacyLanguage: AckLanguage | null = legacyText
    ? /\p{Script=Han}/u.test(legacyText)
      ? 'zh-CN'
      : 'en-US'
    : null;
  return Object.fromEntries(
    ACK_LANGUAGES.map((language) => {
      const own = kept[language];
      return [
        language,
        typeof own === 'string' && own.trim()
          ? own
          : language === legacyLanguage && legacyText
            ? legacyText
            : shippedAck(kind, language),
      ];
    }),
  ) as Acks;
}

/**
 * Which of the twelve answers a language: the same language, Chinese by its script (Traditional for `zh-TW`, `zh-HK`,
 * `zh-MO` and `zh-Hant`, else Simplified); null for a language not among them.
 */
export function ackLanguageOf(
  tag: string | null | undefined,
): AckLanguage | null {
  if (!tag) return null;
  const parts = tag.toLowerCase().split('-');
  if (parts[0] === 'zh')
    return parts.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part))
      ? 'zh-TW'
      : 'zh-CN';
  return ACK_LANGUAGES.find((language) => sameLanguage(language, tag)) ?? null;
}

// What an acknowledgement read before it was kept per language, as NocoSupport filled it in: a text still reading so
// was never written by anyone, and is not taken for theirs.
const LEGACY_SHIPPED = [
  'Hello,\n\nThank you for contacting us. We have received your message and opened ticket #{{number}} for it.\n\nWe will look into it and reply to you by email. To add details or attachments, reply to this email and they will be added to the same ticket.\n\nThis is an automatic confirmation.',
  'Hello,\n\nThank you for contacting us. We have received your message and opened ticket #{{number}} for it.\n\nWe will look into it and reply to you by email. To add details or attachments, reply to this email and they will be added to the same ticket.\n\nBest regards,\nSupport Team\n\nThis is an automatic confirmation.',
  'Hello,\n\nThank you for contacting us. We have received the request you sent through our web form and opened ticket #{{number}} for it.\n\nWe will look into it and reply to you by email. To add details or attachments, reply to this email and they will be added to the same ticket.\n\nBest regards,\nSupport Team\n\nThis is an automatic confirmation.',
];

/** The one text kept before acknowledgements were kept per language, unless it is still as NocoSupport filled it in. */
export function legacyAck(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  return text && !LEGACY_SHIPPED.includes(text) ? text : null;
}

/**
 * The texts to keep from those given: the ones a person changed. A text left as shipped, or empty, is not kept, so a
 * later release's text reaches that language.
 */
export function ownAcks(
  kind: AckKind,
  given: Partial<Record<AckLanguage, string>>,
): Partial<Acks> {
  return Object.fromEntries(
    ACK_LANGUAGES.flatMap((language) => {
      const text = given[language];
      return text?.trim() && text.trim() !== shippedAck(kind, language)
        ? [[language, text]]
        : [];
    }),
  );
}
