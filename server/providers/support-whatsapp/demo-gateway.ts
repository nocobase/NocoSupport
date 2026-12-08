import { randomBytes } from 'node:crypto';

import {
  ChannelError,
  type NumberStanding,
  type WhatsAppChannel,
} from '@nocobase/app-plugin-whatsapp/server';

// The demo's WhatsApp number: its token is sealed like a real one but never sent to Meta, and its Cloud API client
// answers every call locally (`whatsappToken.use({ gateway })` in `server/providers/support-whatsapp.ts`).

export const DEMO_WHATSAPP_ACCESS_TOKEN = 'perchwood-demo-whatsapp-token';
export const DEMO_WHATSAPP_APP_SECRET = 'perchwood-demo-whatsapp-app-secret';
export const DEMO_WHATSAPP_VERIFY_TOKEN = 'perchwood-demo-whatsapp-verify';
/** Meta's id for the made-up number. */
export const DEMO_WHATSAPP_PHONE_NUMBER_ID = '100000000000001';
/** A number in a range the UK regulator keeps for fiction, so it is no one's. */
export const DEMO_WHATSAPP_DISPLAY_PHONE = '+44 7700 900461';

/** The demo number's Cloud API: in good standing, sends accepted, no media, nothing asked of Meta. */
export function demoWhatsappCloudApi(displayName: string): WhatsAppChannel {
  return {
    // No delivery is ever Meta's for the demo's number.
    verify: () => false,
    media: () => Promise.reject(new ChannelError('DEMO_NOT_AVAILABLE', false)),
    standing: (): Promise<NumberStanding> =>
      Promise.resolve({
        displayName,
        displayPhone: DEMO_WHATSAPP_DISPLAY_PHONE,
        qualityRating: 'GREEN',
        status: 'CONNECTED',
      }),
    send: () => Promise.resolve({ waMessageId: demoWhatsappMessageId() }),
  };
}

/** A message id in Meta's shape. */
export function demoWhatsappMessageId(): string {
  return `wamid.${randomBytes(24).toString('base64url')}`;
}
