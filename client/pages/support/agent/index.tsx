import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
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
import { Switch } from '#components/ui/switch';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { LoadError } from '../load-error.js';
import { FormSkeleton } from '../skeletons.js';

interface ModelRef {
  readonly modelService: string;
  readonly model: string;
}
interface Setting {
  readonly version: number;
  readonly values: {
    readonly enabled: boolean;
    readonly model: ModelRef | null;
    readonly triage: 'suggest' | 'off';
    readonly summary: 'on' | 'off';
    readonly customerAgent: 'off' | 'test' | 'suggest';
  };
}
/** `GET /supportAgentStats`: how people have answered what was proposed, per action. */
interface ActionStats {
  readonly action: 'addTag' | 'setPriority' | 'draftReply' | 'customerReply';
  readonly pending: number;
  readonly accepted: number;
  readonly edited: number;
  readonly rejected: number;
  readonly expired: number;
}
/** `GET /api/agents/models`: the enabled services with their chat models. */
interface ModelService {
  readonly name: string;
  readonly title: string;
  readonly models: readonly {
    readonly value: string;
    readonly label: string;
  }[];
}

/** One value for a select: a model's name may hold slashes, and neither part holds a line break. */
const refKey = ({ modelService, model }: ModelRef): string =>
  `${modelService}\n${model}`;

function refOf(key: string): ModelRef {
  const at = key.indexOf('\n');
  return { modelService: key.slice(0, at), model: key.slice(at + 1) };
}

/** Route `/settings/agent`: whether the agents are on, and which model they use. */
export default function AgentSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'settings', id: 'support.agent' },
    action: 'update',
  });
  const setting = useListData<{ data: Setting }>('supportSettings/agent');
  const services = useListData<{ data: ModelService[] }>(
    'agents/models?kind=chat',
  );
  const stats = useListData<{ data: ActionStats[] }>('supportAgentStats');
  const failure = setting.error ?? services.error;
  return (
    <PageContainer>
      <PageHeader
        title={t('agentSettings.title')}
        description={t('agentSettings.description')}
      />
      {failure ? (
        <LoadError
          error={failure}
          onRetry={() => {
            setting.reload();
            services.reload();
          }}
        />
      ) : setting.data && services.data ? (
        <Form
          key={setting.data.data.version}
          setting={setting.data.data}
          services={services.data.data}
          editable={can.can}
          stats={stats.data?.data ?? []}
          onSaved={setting.reload}
        />
      ) : (
        <FormSkeleton />
      )}
    </PageContainer>
  );
}

function Form({
  setting,
  services,
  stats,
  editable,
  onSaved,
}: {
  readonly setting: Setting;
  readonly services: readonly ModelService[];
  readonly stats: readonly ActionStats[];
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const manages = useCan({
    resource: { type: 'settings', id: 'agents.services' },
    action: 'read',
  });
  const [enabled, setEnabled] = useState(setting.values.enabled);
  const [model, setModel] = useState(setting.values.model);
  const [triage, setTriage] = useState(setting.values.triage);
  const [summary, setSummary] = useState(setting.values.summary);
  const [customerAgent, setCustomerAgent] = useState(
    setting.values.customerAgent,
  );
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const options = services.flatMap((service) =>
    service.models.map((option) => ({
      key: refKey({ modelService: service.name, model: option.value }),
      label: `${service.title} · ${option.label}`,
    })),
  );
  // Still shown once its service is gone or turned off, so that saving something else does not quietly change it.
  const items = Object.fromEntries(
    options.map(({ key, label }) => [key, label]),
  );
  if (model && !items[refKey(model)]) items[refKey(model)] = model.model;

  async function save(): Promise<void> {
    if (enabled && !model) {
      setError(t('agentSettings.modelRequired'));
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await api.request({
        path: 'supportSettings/agent',
        method: 'PUT',
        json: {
          version: setting.version,
          values: { enabled, model, triage, summary, customerAgent },
        },
      });
      toaster.show({ type: 'success', title: t('agentSettings.saved') });
      onSaved();
    } catch (failure: unknown) {
      setError(
        reasonOf(failure) === 'AGENT_MODEL_REQUIRED'
          ? t('agentSettings.modelRequired')
          : statusOf(failure) === 409
            ? t('agentSettings.changed')
            : statusOf(failure) === 403
              ? t('support.saveError.forbidden')
              : t('supportEdit.saveFailed'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      className='flex max-w-xl flex-col gap-6'
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor='agent-model'>
            {t('agentSettings.model')}
          </FieldLabel>
          <Select
            value={model ? refKey(model) : ''}
            disabled={!editable || !Object.keys(items).length}
            items={items}
            onValueChange={(value) => setModel(value ? refOf(value) : null)}
          >
            <SelectTrigger id='agent-model' className='w-full'>
              <SelectValue placeholder={t('agentSettings.chooseModel')} />
            </SelectTrigger>
            <SelectContent>
              {services.map((service) => (
                <SelectGroup key={service.name}>
                  <SelectLabel>{service.title}</SelectLabel>
                  {service.models.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={refKey({
                        modelService: service.name,
                        model: option.value,
                      })}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            {options.length
              ? t('agentSettings.modelHint')
              : t('agentSettings.noModels')}
          </FieldDescription>
          {manages.can ? (
            <div>
              <Button
                variant='outline'
                size='sm'
                nativeButton={false}
                render={<Link to='/settings/models' />}
              >
                {t('agentSettings.manageModels')}
              </Button>
            </div>
          ) : null}
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-enabled'
            disabled={!editable}
            checked={enabled}
            onCheckedChange={setEnabled}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-enabled'>
              {t('agentSettings.enabled')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.enabledHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor='agent-triage'>
            {t('agentSettings.triage')}
          </FieldLabel>
          <Select
            value={triage}
            disabled={!editable}
            items={{
              suggest: t('agentSettings.levels.suggest'),
              off: t('agentSettings.levels.off'),
            }}
            onValueChange={(value) => {
              if (value === 'suggest' || value === 'off') setTriage(value);
            }}
          >
            <SelectTrigger id='agent-triage' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value='suggest'>
                  {t('agentSettings.levels.suggest')}
                </SelectItem>
                <SelectItem value='auto' disabled>
                  {t('agentSettings.levels.auto')}
                </SelectItem>
                <SelectItem value='off'>
                  {t('agentSettings.levels.off')}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>{t('agentSettings.boundaryHint')}</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor='agent-customer'>
            {t('agentSettings.customerAgent')}
          </FieldLabel>
          <Select
            value={customerAgent}
            disabled={!editable}
            items={{
              off: t('agentSettings.customerLevels.off'),
              test: t('agentSettings.customerLevels.test'),
              suggest: t('agentSettings.customerLevels.suggest'),
            }}
            onValueChange={(value) => {
              if (value === 'off' || value === 'test' || value === 'suggest')
                setCustomerAgent(value);
            }}
          >
            <SelectTrigger id='agent-customer' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value='off'>
                  {t('agentSettings.customerLevels.off')}
                </SelectItem>
                <SelectItem value='test'>
                  {t('agentSettings.customerLevels.test')}
                </SelectItem>
                <SelectItem value='suggest'>
                  {t('agentSettings.customerLevels.suggest')}
                </SelectItem>
                <SelectItem value='auto' disabled>
                  {t('agentSettings.customerLevels.auto')}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {t('agentSettings.customerAgentHint')}
          </FieldDescription>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-summary'
            disabled={!editable}
            checked={summary === 'on'}
            onCheckedChange={(checked) => setSummary(checked ? 'on' : 'off')}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-summary'>
              {t('agentSettings.summary')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.summaryHint')}
            </FieldDescription>
          </div>
        </Field>
        {error ? <FieldError errors={[{ message: error }]} /> : null}
        {editable ? (
          <div>
            <Button type='submit' disabled={busy}>
              {busy ? <Spinner data-icon='inline-start' /> : null}
              {t('agentSettings.save')}
            </Button>
          </div>
        ) : null}
      </FieldGroup>
      <section className='flex flex-col gap-2'>
        <h2 className='text-sm font-medium'>{t('agentSettings.acceptance')}</h2>
        <dl className='flex flex-col divide-y rounded-lg border text-sm'>
          {stats.map((row) => {
            const decided = row.accepted + row.edited + row.rejected;
            return (
              <div
                key={row.action}
                className='flex items-center justify-between gap-4 px-3 py-2'
              >
                <dt>{t(`agentSettings.actions.${row.action}`)}</dt>
                <dd className='text-muted-foreground tabular-nums'>
                  {decided
                    ? `${Math.round((row.accepted / decided) * 100)}% · ${t(
                        'agentSettings.decided',
                        {
                          accepted: row.accepted,
                          edited: row.edited,
                          rejected: row.rejected,
                        },
                      )}`
                    : t('agentSettings.noDecisions')}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </form>
  );
}
