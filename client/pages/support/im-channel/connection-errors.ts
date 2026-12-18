import { ApiClientError } from '@nocobase/app-client';
import { reasonOf, statusOf } from '../errors.js';
import type { ImGroupProvider } from './types.js';

type Translate = (key: string, options?: Record<string, unknown>) => string;

function metadataOf(failure: unknown) {
  if (!(failure instanceof ApiClientError)) return;
  const payload = failure.payload as
    { error?: { metadata?: { code?: unknown; field?: unknown } } } | undefined;
  return payload?.error?.metadata;
}

export function channelErrorCode(failure: unknown): string {
  const code = metadataOf(failure)?.code;
  return typeof code === 'string' ? code : '—';
}

export function saveError(
  channel: ImGroupProvider,
  failure: unknown,
  t: Translate,
): string {
  const reason = reasonOf(failure);
  const prefix = channel.toUpperCase();
  if (reason === `${prefix}_UNREACHABLE`) return t(`${channel}.unreachable`);
  if (reason === `${prefix}_SECRETS_NOT_CONFIGURED`)
    return t(`${channel}.secretsNotConfigured`);
  if (reason === 'DISCORD_INTENT_MISSING') return t('discord.intentMissing');
  if (
    reason === 'DISCORD_TOKEN_REFUSED' ||
    reason === 'WECHAT_REFUSED' ||
    reason === `${prefix}_CREDENTIALS_REFUSED`
  ) {
    const code = channelErrorCode(failure);
    if (channel === 'wechat' && code === '60020')
      return t('wechat.ipNotTrusted');
    if (channel === 'slack')
      return t('slack.refused', {
        code,
        field: t(
          metadataOf(failure)?.field === 'appToken'
            ? 'slack.appToken'
            : 'slack.botToken',
        ),
      });
    return t(`${channel}.refused`, { code });
  }
  return statusOf(failure) === 403
    ? t('support.saveError.forbidden')
    : t('supportEdit.saveFailed');
}
