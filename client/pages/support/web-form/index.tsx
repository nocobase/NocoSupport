import { copyText, useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { CopyIcon } from 'lucide-react';
import { type FormEvent, type ReactElement, useState } from 'react';
import { Link, useHref, useSearchParams } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { SETTINGS_IN_DRAWER } from '../channel-settings-drawer.js';
import { ChannelTile } from '../channels/channel-tile.js';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#components/ui/select';
import { Spinner } from '#components/ui/spinner';
import { Switch } from '#components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/ui/tabs';
import { useListData } from '#hooks/use-list-data';

import { SecretField } from '../api-clients/secret-field.js';
import { AckEditor } from '../ack-editor.js';
import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import {
  settingsCard,
  twoColumnFields,
  settingsPage,
} from '../settings-layout.js';
import { TableSkeleton } from '../skeletons.js';
import { FormFailure } from '../form-failure.js';
import { useSettingsLeave } from '../../settings/hooks.js';

interface Setting {
  readonly version: number;
  readonly values: {
    readonly enabled: boolean;
    readonly mailboxId: string | null;
    readonly acknowledge?: boolean;
    /** Every language's text, as the server answers it. */
    readonly acks?: Readonly<Record<string, string>>;
  };
}
interface Mailbox {
  readonly id: string;
  readonly address: string;
  readonly displayName: string;
}

const mailboxLabel = ({ displayName, address }: Mailbox) =>
  `${displayName} <${address}>`;

/** The frame that shows the form inside another page, tall enough for it with no scroll bar of its own. */
const embedCode = (address: string, title: string): string =>
  `<iframe src="${address}" title="${title.replaceAll('"', '&quot;')}" style="width: 100%; height: 900px; border: 0"></iframe>`;

/**
 * How to show the form inside a page of one's own site: the code, wrapped so it reads whole, with its copy button and
 * what to know about it.
 */
function EmbedCode({ code }: { readonly code: string }): ReactElement {
  const { t } = useTranslation();
  const toaster = useToaster();
  return (
    // Across the form's row, so the code reads on as few lines as it can.
    <Field className='col-span-full'>
      <FieldLabel>{t('webForm.embed')}</FieldLabel>
      <div className='flex items-center gap-3 rounded-lg border bg-muted/40 py-2 pr-2 pl-3'>
        <code
          aria-label={t('webForm.embed')}
          className='min-w-0 flex-1 font-mono text-xs break-all whitespace-pre-wrap'
        >
          {code}
        </code>
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={() => {
            void copyText(code).then((success) => {
              toaster.show({
                type: success ? 'success' : 'error',
                title: t(
                  success
                    ? 'apiClients.secret.copied'
                    : 'apiClients.secret.copyFailed',
                ),
              });
            });
          }}
        >
          <CopyIcon data-icon='inline-start' />
          {t('apiClients.secret.copy')}
        </Button>
      </div>
      <FieldDescription>{t('webForm.embedHint')}</FieldDescription>
    </Field>
  );
}

/** Where the link goes in the translated words, which are split there. */
const LINK_MARK = '\u0000';

/** That no mailbox is enabled, its words linking to where one is added. */
function NoMailbox(): ReactElement {
  const { t } = useTranslation();
  const [before, after = ''] = t('webForm.noMailbox', {
    link: LINK_MARK,
  }).split(LINK_MARK);
  return (
    <>
      {before}
      <Link to='/settings/support-mailboxes' className='text-primary'>
        {t('webForm.noMailboxLink')}
      </Link>
      {after}
    </>
  );
}

/** Route `/settings/web-form`: whether the public form is open, and which mailbox answers from it. */
export default function WebFormPage({
  inDrawer = false,
}: {
  /** Shown in a drawer over a page under Service > Channels (`ChannelSettingsDrawer`). */
  readonly inDrawer?: boolean;
} = {}): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'resource', id: 'support.webForm' },
    action: 'update',
  });
  const setting = useListData<{ data: Setting }>('supportSettings/webForm');
  const mailboxes = useListData<{ data: Mailbox[] }>(
    'supportWebForm/mailboxes',
  );
  const failure = setting.error ?? mailboxes.error;
  return (
    <PageContainer className={inDrawer ? SETTINGS_IN_DRAWER : settingsPage}>
      <PageHeader
        compact
        media={<ChannelTile source='form' />}
        title={t('webForm.title')}
        description={t('webForm.description')}
      />
      {failure ? (
        <LoadError
          error={failure}
          onRetry={() => {
            setting.reload();
            mailboxes.reload();
          }}
        />
      ) : setting.data && mailboxes.data ? (
        // Not remade when it is saved: one card's Save leaves what is being written in the other as it is.
        <Form
          setting={setting.data.data}
          mailboxes={mailboxes.data.data}
          editable={can.can}
          onSaved={setting.reload}
        />
      ) : (
        <TableSkeleton />
      )}
    </PageContainer>
  );
}

function Form({
  setting,
  mailboxes,
  editable,
  onSaved,
}: {
  readonly setting: Setting;
  readonly mailboxes: readonly Mailbox[];
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const href = useHref('/support-request');
  const [enabled, setEnabled] = useState(setting.values.enabled);
  const [mailboxId, setMailboxId] = useState(setting.values.mailboxId);
  const [acknowledge, setAcknowledge] = useState(
    setting.values.acknowledge ?? true,
  );
  // Every language's text, as shipped until someone changes one.
  const [acks, setAcks] = useState(setting.values.acks ?? {});
  // What was last saved, so a change is told apart from it; the page's own copy comes a moment later.
  const [saved, setSaved] = useState({
    enabled,
    mailboxId,
    acknowledge,
    acks,
  });
  // Each card saves what it shows, and says over its fields why it did not.
  const [errors, setErrors] = useState<Partial<Record<Card, string>>>({});
  const [busy, setBusy] = useState<Card | null>(null);
  const [search, setSearch] = useSearchParams();
  const tab: Card = search.get('tab') === 'ack' ? 'ack' : 'form';
  // Either card with changes asks before the page, or the drawer it is in, is left; both stay mounted between the tabs.
  const leave = useSettingsLeave(
    JSON.stringify(saved) !==
      JSON.stringify({ enabled, mailboxId, acknowledge, acks }),
    busy !== null,
    undefined,
    undefined,
    { withinPage: true },
  );

  async function save(card: Card): Promise<void> {
    const stored = setting.values;
    const values =
      card === 'form'
        ? {
            enabled,
            mailboxId,
            acknowledge: stored.acknowledge ?? true,
            acks: stored.acks ?? {},
          }
        : {
            enabled: stored.enabled,
            mailboxId: stored.mailboxId,
            acknowledge,
            acks,
          };
    const failed = (message: string | undefined) =>
      setErrors((current) => ({ ...current, [card]: message }));
    if (card === 'form' && enabled && !mailboxId) {
      failed(t('webForm.mailboxRequired'));
      return;
    }
    failed(undefined);
    setBusy(card);
    try {
      await api.request({
        path: 'supportSettings/webForm',
        method: 'PUT',
        json: { version: setting.version, values },
      });
      toaster.show({ type: 'success', title: t('webForm.saved') });
      // Saved: leaving does not ask about this card; the other still counts.
      setSaved((current) => ({
        ...current,
        ...(card === 'form' ? { enabled, mailboxId } : { acknowledge, acks }),
      }));
      onSaved();
    } catch (failure: unknown) {
      failed(
        reasonOf(failure) === 'WEB_FORM_MAILBOX_REQUIRED'
          ? t('webForm.mailboxRequired')
          : statusOf(failure) === 409
            ? t('webForm.changed')
            : statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
      );
    } finally {
      setBusy(null);
    }
  }

  const failure = (card: Card) =>
    errors[card] ? <FormFailure message={errors[card]} /> : null;
  const saveRow = (card: Card) =>
    editable ? (
      <div>
        <Button type='submit' disabled={busy !== null}>
          {busy === card ? <Spinner data-icon='inline-start' /> : null}
          {t('webForm.save')}
        </Button>
      </div>
    ) : null;
  const submit =
    (card: Card) =>
    (event: FormEvent<HTMLFormElement>): void => {
      event.preventDefault();
      void save(card);
    };

  return (
    // Two tabs, the form itself and its acknowledgement, each saved on its own; the tab is in the address, so a refresh
    // keeps it. The tab names what is in it, so neither card has a heading of its own.
    <Tabs
      value={tab}
      onValueChange={(next) =>
        setSearch(
          (current) => {
            const params = new URLSearchParams(current);
            if (next === 'ack') params.set('tab', 'ack');
            else params.delete('tab');
            return params;
          },
          { replace: true },
        )
      }
      className='gap-4'
    >
      <TabsList
        variant='line'
        className='h-auto max-w-full flex-wrap justify-start border-b pb-1'
      >
        <TabsTrigger value='form' className='flex-none px-2'>
          {t('webForm.formCard')}
        </TabsTrigger>
        <TabsTrigger value='ack' className='flex-none px-2'>
          {t('webForm.acknowledge')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value='form' keepMounted>
        <form noValidate className={settingsCard} onSubmit={submit('form')}>
          {failure('form')}
          <FieldGroup className={twoColumnFields}>
            {/* Whether it is open first: the rest is what it needs and where it is. */}
            <Field orientation='horizontal'>
              <Switch
                id='web-form-enabled'
                disabled={!editable}
                checked={enabled}
                onCheckedChange={setEnabled}
              />
              <FieldLabel htmlFor='web-form-enabled'>
                {t('webForm.enabled')}
              </FieldLabel>
            </Field>
            <Field>
              <FieldLabel htmlFor='web-form-mailbox'>
                {t('webForm.mailbox')}
              </FieldLabel>
              <Select
                value={mailboxId ?? ''}
                disabled={!editable || !mailboxes.length}
                items={Object.fromEntries(
                  mailboxes.map((mailbox) => [
                    mailbox.id,
                    mailboxLabel(mailbox),
                  ]),
                )}
                onValueChange={(value) => setMailboxId(value)}
              >
                <SelectTrigger id='web-form-mailbox' className='w-full'>
                  <SelectValue placeholder={t('webForm.chooseMailbox')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {mailboxes.map((mailbox) => (
                      <SelectItem key={mailbox.id} value={mailbox.id}>
                        {mailboxLabel(mailbox)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>
                {mailboxes.length ? t('webForm.mailboxHint') : <NoMailbox />}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel>{t('webForm.address')}</FieldLabel>
              <SecretField
                value={`${window.location.origin}${href}`}
                label={t('webForm.address')}
                open={t('webForm.open')}
              />
              <FieldDescription>{t('webForm.addressHint')}</FieldDescription>
            </Field>
            <EmbedCode
              code={embedCode(
                `${window.location.origin}${href}`,
                t('webForm.embedFrameTitle'),
              )}
            />
          </FieldGroup>
          {saveRow('form')}
        </form>
      </TabsContent>
      <TabsContent value='ack' keepMounted>
        <form noValidate className={settingsCard} onSubmit={submit('ack')}>
          {failure('ack')}
          <FieldGroup>
            {/* As a chat channel's preset replies: the switch in the text's own label, the text greyed while it is off. */}
            <AckEditor
              kind='webForm'
              label={t('webForm.acknowledge')}
              hint={t('webForm.ackHint', { number: '{{number}}' })}
              rows={9}
              texts={acks}
              disabled={!editable || !acknowledge}
              onChange={setAcks}
              toggle={
                <Switch
                  aria-label={t('webForm.sendAck')}
                  disabled={!editable}
                  checked={acknowledge}
                  onCheckedChange={setAcknowledge}
                />
              }
            />
          </FieldGroup>
          {saveRow('ack')}
        </form>
      </TabsContent>
      {leave.dialog}
    </Tabs>
  );
}

/** The page's cards, each saved on its own. */
type Card = 'form' | 'ack';
