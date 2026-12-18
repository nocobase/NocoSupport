import { useApiClient, useService, useToaster } from '@nocobase/app-client';
import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { connectionFormsToken } from '@nocobase/app-plugin-connections/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router';

import { FeedbackForm } from '#components/feedback-form';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '#components/ui/input-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { useRouteOverlay } from '#components/use-route-overlay';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { RequiredMark } from '../required-mark.js';
import { UnknownOutcome } from '../unknown-outcome.js';
import { usePendingOutcome } from '../use-pending-outcome.js';
import type { ChannelNotificationsOutletContext } from './index.js';
import {
  CHANNEL_NOTIFICATION_EVENTS,
  channelsPath,
  channelText,
  choosesChannel,
  connectionLabel,
  CONNECTIONS_PATH,
  RULES_PATH,
  UNASSIGNED_DELAY,
  type ChannelNotificationConnection,
  type ChannelNotificationEvent,
  type ChannelNotificationRule,
  type PostableServer,
} from './types.js';

// The form of the dialogs that add a rule (`new.tsx`) and change where one posts (`edit.tsx`).

/** The refusals of the channel list the dialog explains in their own words. */
const CHANNEL_REASONS = new Set([
  'NOTIFICATIONS_OFF',
  'BOT_TOKEN_MISSING',
  'DISCORD_UNAVAILABLE',
  'FEISHU_UNAVAILABLE',
  'SLACK_UNAVAILABLE',
  'CONNECTION_NOT_FOUND',
]);

/** The refusals of the minutes an unassigned-ticket rule waits. */
const DELAY_REASONS = new Set([
  'DELAY_REQUIRED',
  'DELAY_OUT_OF_RANGE',
  'DELAY_NOT_ALLOWED',
]);

interface RuleInput {
  /** Always sent on create; on edit only when it changes. */
  readonly event?: ChannelNotificationEvent;
  /** For `ticketUnassigned` only; on edit only when the event or the minutes change. */
  readonly delayMinutes?: number;
  readonly connectionId: string;
  readonly channelId: string | null;
}

/** The minutes typed, when they are a whole number the server takes. */
function delayOf(value: string): number | null {
  const text = value.trim();
  if (!/^\d+$/u.test(text)) return null;
  const minutes = Number(text);
  return minutes >= UNASSIGNED_DELAY.min && minutes <= UNASSIGNED_DELAY.max
    ? minutes
    : null;
}

export function RuleFooter({
  formId,
  submitting,
  ready,
  gone = false,
  submitLabel,
}: {
  readonly formId: string;
  readonly submitting: boolean;
  /** Whether there is something to save; without a connection to choose there is not. */
  readonly ready: boolean;
  /** The rule is gone: only Close is left. */
  readonly gone?: boolean;
  readonly submitLabel: string;
}): ReactElement {
  const { t } = useTranslation();
  const { close, isClosing } = useRouteOverlay();
  if (gone)
    return (
      <Button
        type='button'
        variant='outline'
        disabled={isClosing}
        onClick={() => void close()}
      >
        {t('actions.close')}
      </Button>
    );
  return (
    <>
      <Button
        type='button'
        variant='outline'
        disabled={submitting}
        onClick={() => void close()}
      >
        {t('actions.cancel')}
      </Button>
      {ready ? (
        <Button type='submit' form={formId} disabled={submitting}>
          {submitting ? <Spinner data-icon='inline-start' /> : null}
          {submitting ? t('actions.saving') : submitLabel}
        </Button>
      ) : null}
    </>
  );
}

/** A bot connection's postable channels, read when it is chosen. */
function useServers(connection: ChannelNotificationConnection | undefined): {
  readonly servers: readonly PostableServer[] | undefined;
  readonly error: unknown;
} {
  const api = useApiClient();
  const [state, setState] = useState<{
    readonly id: string;
    readonly servers?: readonly PostableServer[];
    readonly error?: unknown;
  }>();
  const id = choosesChannel(connection?.platform) ? connection?.id : undefined;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api
      .request<{ data: PostableServer[] }>({
        path: channelsPath(id),
        signal: controller.signal,
      })
      .then(
        ({ data }) => {
          if (!controller.signal.aborted) setState({ id, servers: data });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setState({ id, error });
        },
      );
    return () => controller.abort();
  }, [api, id]);
  return state && state.id === id
    ? { servers: state.servers, error: state.error }
    : { servers: undefined, error: undefined };
}

/**
 * The event (a new ticket, an SLA breach, or a ticket nobody has taken after the minutes typed), a connection that can
 * post (a Discord, Feishu or Slack bot with notifications on) and the channel or group it posts in. With `rule` it starts
 * from the rule as it is and saves with `PATCH`, sending the event and the minutes only when they change; the rule's own
 * connection stays a choice even when it can no longer post, so the server says why.
 */
export function RuleForm({
  formId,
  rule,
  onReadyChange,
  onSubmittingChange,
  onGone,
}: {
  readonly formId: string;
  readonly rule?: ChannelNotificationRule;
  readonly onReadyChange: (ready: boolean) => void;
  readonly onSubmittingChange: (submitting: boolean) => void;
  /** The rule was deleted meanwhile (edit only). */
  readonly onGone?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const { close } = useRouteOverlay();
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useAuthentication();
  const { reload } = useOutletContext<ChannelNotificationsOutletContext>();
  const outcome = usePendingOutcome<RuleInput>(
    `${session?.user.id}:support:${formId}${rule ? `:${rule.id}` : ''}`,
  );
  const request = useListData<{ data: ChannelNotificationConnection[] }>(
    CONNECTIONS_PATH,
  );
  const initialConnectionId = rule?.connection ? rule.connectionId : '';
  const initialChannelId = rule?.connection ? (rule.channelId ?? '') : '';
  const initialEvent: ChannelNotificationEvent = rule?.event ?? 'ticketCreated';
  const initialDelay = String(rule?.delayMinutes ?? UNASSIGNED_DELAY.default);
  const connections = (request.data?.data ?? []).filter(
    (connection) => connection.usable || connection.id === initialConnectionId,
  );
  const [connectionId, setConnectionId] = useState(initialConnectionId);
  const [channelId, setChannelId] = useState(initialChannelId);
  const [event, setEvent] = useState<ChannelNotificationEvent>(initialEvent);
  const [delay, setDelay] = useState(initialDelay);
  const waits = event === 'ticketUnassigned';
  const [errors, setErrors] = useState<{
    connection?: string;
    channel?: string;
    delay?: string;
    root?: string;
  }>({});
  const connection = connections.find((one) => one.id === connectionId);
  // The platform plugins' connection forms, for each platform's logo beside its connections, as the list shows it.
  const forms = useService(connectionFormsToken);
  const connectionOption = (one: ChannelNotificationConnection) => {
    const Icon = forms.get(one.platform)?.icon;
    return (
      <span className='flex min-w-0 items-center gap-2'>
        {Icon ? <Icon aria-hidden className='size-4 shrink-0' /> : null}
        <span className='truncate'>{connectionItems[one.id]}</span>
      </span>
    );
  };
  const isBot = choosesChannel(connection?.platform);
  // A Feishu bot posts in a group, a Discord or Slack bot in a channel.
  const isGroup = connection?.platform === 'feishu';
  const { servers, error: serversError } = useServers(connection);
  const ready = request.data !== undefined && connections.length > 0;
  useEffect(() => onReadyChange(ready), [onReadyChange, ready]);
  // Once the rule is saved nothing is left to lose, though the list's reload renders this form again before it closes.
  const savedRef = useRef(false);
  // The rule as it was read, or a new rule's starting choices; the minutes count only for the event that waits.
  const savedValues = {
    event: initialEvent,
    delay: initialEvent === 'ticketUnassigned' ? initialDelay : null,
    connectionId: initialConnectionId,
    channelId: initialChannelId,
  };
  const values = () =>
    savedRef.current
      ? savedValues
      : { event, delay: waits ? delay : null, connectionId, channelId };

  const eventItems = Object.fromEntries(
    CHANNEL_NOTIFICATION_EVENTS.map((one) => [
      one,
      t(`channelNotifications.events.${one}`),
    ]),
  );

  const connectionItems = Object.fromEntries(
    connections.map((one) => [
      one.id,
      `${connectionLabel(one)} · ${t(`channelNotifications.platforms.${one.platform}`)}`,
    ]),
  );
  const channelItems: Record<string, string> = Object.fromEntries(
    (servers ?? []).flatMap((server) =>
      server.channels.map((channel) => [
        channel.id,
        channelText(channel.id, channel.name),
      ]),
    ),
  );
  // The rule's channel by its id until the bot's channels are read, or when the bot can no longer see it.
  if (channelId && !channelItems[channelId])
    channelItems[channelId] = channelText(channelId, channelId);

  async function submit(again?: RuleInput): Promise<void> {
    const delayMinutes = delayOf(delay);
    if (!again) {
      if (waits && delayMinutes === null) {
        setErrors({ delay: t('channelNotifications.form.delayInvalid') });
        return;
      }
      if (!connection) {
        setErrors({
          connection: t('channelNotifications.form.connectionRequired'),
        });
        return;
      }
      if (isBot && !channelId) {
        setErrors({
          channel: t(
            isGroup
              ? 'channelNotifications.form.groupRequired'
              : 'channelNotifications.form.channelRequired',
          ),
        });
        return;
      }
    }
    const eventChanged = !rule || event !== rule.event;
    const json: RuleInput = again ?? {
      ...(eventChanged ? { event } : {}),
      ...(waits &&
      delayMinutes !== null &&
      (eventChanged || delayMinutes !== rule?.delayMinutes)
        ? { delayMinutes }
        : {}),
      connectionId,
      channelId: isBot ? channelId : null,
    };
    setErrors({});
    onSubmittingChange(true);
    try {
      const result = await outcome.run(json, (key, signal) =>
        api.request<{ data: ChannelNotificationRule }>({
          path: rule
            ? `${RULES_PATH}/${encodeURIComponent(rule.id)}`
            : RULES_PATH,
          method: rule ? 'PATCH' : 'POST',
          headers: { 'Idempotency-Key': key },
          json,
          signal,
        }),
      );
      if (!result) return;
      const target = connections.find((one) => one.id === json.connectionId);
      toaster.show({
        type: 'success',
        title: t(
          rule
            ? 'channelNotifications.form.saved'
            : 'channelNotifications.form.created',
          {
            name: json.channelId
              ? (channelItems[json.channelId] ?? `#${json.channelId}`)
              : target
                ? connectionLabel(target)
                : '',
          },
        ),
      });
      savedRef.current = true;
      onSubmittingChange(false);
      reload();
      // Within the save, so leaving does not ask to discard it; not `close()`, which waits while a FeedbackForm's save
      // runs.
      await navigate(
        { pathname: '..', search: location.search },
        { replace: true },
      );
    } catch (failure: unknown) {
      const reason = reasonOf(failure);
      if (reason === 'CHANNEL_NOTIFICATION_RULE_NOT_FOUND') {
        savedRef.current = true;
        reload();
        onGone?.();
      } else if (reason === 'CHANNEL_NOTIFICATION_RULE_EXISTS')
        setErrors(
          json.channelId
            ? { channel: t('channelNotifications.form.exists') }
            : { connection: t('channelNotifications.form.exists') },
        );
      else if (reason && DELAY_REASONS.has(reason))
        setErrors({ delay: t('channelNotifications.form.delayInvalid') });
      else if (reason && CHANNEL_REASONS.has(reason))
        setErrors({
          connection: t(`channelNotifications.channelErrors.${reason}`),
        });
      else
        setErrors({
          root:
            statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
        });
    } finally {
      onSubmittingChange(false);
    }
  }

  if (request.error)
    return <LoadError error={request.error} onRetry={request.reload} />;
  if (request.data === undefined)
    return (
      <div className='flex min-h-24 items-center justify-center'>
        <Spinner aria-label={t('status.loading')} />
      </div>
    );
  if (!connections.length)
    return (
      <div className='flex flex-col items-start gap-3 text-sm'>
        <p className='text-muted-foreground'>
          {t('channelNotifications.form.noConnections')}
        </p>
        <Button
          variant='outline'
          render={<Link to='/settings/connections' />}
          nativeButton={false}
        >
          {t('channelNotifications.form.openConnections')}
        </Button>
      </div>
    );

  const serversReason = reasonOf(serversError);
  const serversMessage = serversError
    ? serversReason && CHANNEL_REASONS.has(serversReason)
      ? t(`channelNotifications.channelErrors.${serversReason}`)
      : statusOf(serversError) === 403
        ? t('channelNotifications.channelErrors.forbidden')
        : t('channelNotifications.channelErrors.failed')
    : undefined;
  const privateHint = (
    <FieldDescription>
      {t(
        isGroup
          ? 'channelNotifications.form.groupPrivateHint'
          : 'channelNotifications.form.privateHint',
      )}
    </FieldDescription>
  );

  return (
    <FeedbackForm
      id={formId}
      noValidate
      values={values}
      savedValues={savedValues}
      onSubmit={async () => {
        await submit();
      }}
    >
      <UnknownOutcome
        outcome={outcome}
        onResend={(input) => void submit(input)}
        check={async (original) => {
          if (!original) {
            reload();
            return 'unclear';
          }
          const { data } = await api.request<{
            data: ChannelNotificationRule[];
          }>({
            path: RULES_PATH,
            method: 'GET',
          });
          reload();
          const { input, at } = original;
          const sentEvent = input.event ?? rule?.event;
          const sentDelay =
            sentEvent === 'ticketUnassigned'
              ? (input.delayMinutes ?? rule?.delayMinutes)
              : null;
          const match = data.find(
            (row) =>
              (!rule || row.id === rule.id) &&
              row.event === sentEvent &&
              row.delayMinutes === sentDelay &&
              row.connectionId === input.connectionId &&
              row.channelId === input.channelId,
          );
          if (!match) return 'notFound';
          // A pre-existing destination can look just like a lost create.
          return rule || Date.parse(match.createdAt) >= at
            ? 'found'
            : 'unclear';
        }}
        onReleased={(result) => {
          if (result !== 'committed') return;
          savedRef.current = true;
          void close();
        }}
      />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${formId}-event`}>
            {t('channelNotifications.form.event')}
            <RequiredMark />
          </FieldLabel>
          <Select
            value={event}
            items={eventItems}
            onValueChange={(value) => {
              if (!value) return;
              setEvent(value);
              setErrors((current) => ({
                ...current,
                delay: undefined,
                root: undefined,
              }));
            }}
          >
            <SelectTrigger id={`${formId}-event`} className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHANNEL_NOTIFICATION_EVENTS.map((one) => (
                <SelectItem key={one} value={one}>
                  {eventItems[one]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {waits ? (
          <Field data-invalid={Boolean(errors.delay)}>
            <FieldLabel htmlFor={`${formId}-delay`}>
              {t('channelNotifications.form.delay')}
              <RequiredMark />
            </FieldLabel>
            <InputGroup className='w-40'>
              <InputGroupInput
                id={`${formId}-delay`}
                type='number'
                inputMode='numeric'
                step={1}
                value={delay}
                aria-invalid={errors.delay ? true : undefined}
                onChange={(change) => {
                  setDelay(change.target.value);
                  setErrors((current) => ({ ...current, delay: undefined }));
                }}
              />
              <InputGroupAddon align='inline-end'>
                <InputGroupText>
                  {t('channelNotifications.form.minutes')}
                </InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            <FieldError
              errors={[errors.delay ? { message: errors.delay } : undefined]}
            />
          </Field>
        ) : null}

        <Field data-invalid={Boolean(errors.connection)}>
          <FieldLabel htmlFor={`${formId}-connection`}>
            {t('channelNotifications.form.connection')}
            <RequiredMark />
          </FieldLabel>
          <Select
            value={connectionId}
            items={connectionItems}
            onValueChange={(value) => {
              setConnectionId(String(value ?? ''));
              setChannelId('');
              setErrors({});
            }}
          >
            <SelectTrigger
              id={`${formId}-connection`}
              className='w-full'
              aria-invalid={errors.connection ? true : undefined}
            >
              <SelectValue
                placeholder={t('channelNotifications.form.chooseConnection')}
              >
                {(value: string | null) => {
                  const chosen = connections.find((one) => one.id === value);
                  return chosen
                    ? connectionOption(chosen)
                    : t('channelNotifications.form.chooseConnection');
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {connections.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {connectionOption(one)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError
            errors={[
              errors.connection ? { message: errors.connection } : undefined,
            ]}
          />
        </Field>

        {isBot ? (
          <Field data-invalid={Boolean(errors.channel || serversMessage)}>
            <FieldLabel htmlFor={`${formId}-channel`}>
              {t(
                isGroup
                  ? 'channelNotifications.form.group'
                  : 'channelNotifications.form.channel',
              )}
              <RequiredMark />
            </FieldLabel>
            <Select
              value={channelId}
              items={channelItems}
              disabled={!servers?.some((server) => server.channels.length)}
              onValueChange={(value) => {
                setChannelId(String(value ?? ''));
                setErrors((current) => ({ ...current, channel: undefined }));
              }}
            >
              <SelectTrigger
                id={`${formId}-channel`}
                className='w-full'
                aria-invalid={errors.channel ? true : undefined}
              >
                <SelectValue
                  placeholder={
                    servers === undefined && !serversError
                      ? t(
                          isGroup
                            ? 'channelNotifications.form.loadingGroups'
                            : 'channelNotifications.form.loadingChannels',
                        )
                      : t(
                          isGroup
                            ? 'channelNotifications.form.chooseGroup'
                            : 'channelNotifications.form.chooseChannel',
                        )
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {(servers ?? []).map((server) => (
                  <SelectGroup key={server.serverId}>
                    {server.serverName ? (
                      <SelectLabel>{server.serverName}</SelectLabel>
                    ) : null}
                    {server.channels.map((channel) => (
                      <SelectItem key={channel.id} value={channel.id}>
                        {channelText(channel.id, channel.name)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {servers && !servers.some((server) => server.channels.length) ? (
              <FieldDescription>
                {t(
                  isGroup
                    ? 'channelNotifications.form.noGroups'
                    : 'channelNotifications.form.noChannels',
                )}
              </FieldDescription>
            ) : null}
            {privateHint}
            <FieldError
              errors={[
                errors.channel
                  ? { message: errors.channel }
                  : serversMessage
                    ? { message: serversMessage }
                    : undefined,
              ]}
            />
          </Field>
        ) : null}

        {errors.root ? (
          <p role='alert' className='text-sm text-destructive'>
            {errors.root}
          </p>
        ) : null}
      </FieldGroup>
    </FeedbackForm>
  );
}
