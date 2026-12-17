import type {
  MailProviderIdentity,
  MailService,
} from '@nocobase/app-plugin-mail/server';
import { MAIL_DOMAIN } from '@nocobase/app-plugin-mail/server/route-kit';
import { ApiError } from '@nocobase/app-server/router';
import { getRequestLocale, getRequestTranslator } from '@nocobase/i18n/server';
import type { Context } from 'hono';

// Mail looks up the connection method before checking configuration. An unknown
// type would throw a plain Error there, bypassing MAIL_PROVIDER_UNAVAILABLE.
export async function requireMailProvider(
  context: Context,
  mail: MailService,
  { type, name }: MailProviderIdentity,
) {
  const providers = await mail.listProviders();
  if (
    providers.some(
      (provider) =>
        provider.type === type &&
        provider.name === name &&
        provider.configured !== false,
    )
  )
    return;

  throw new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: 'MAIL_PROVIDER_UNAVAILABLE',
    domain: MAIL_DOMAIN,
    message: 'The selected mail provider is not configured or is disabled.',
    localizedMessage: {
      locale: getRequestLocale(context) ?? 'en-US',
      message: getRequestTranslator(context)('mail.providerUnavailable'),
    },
  });
}
