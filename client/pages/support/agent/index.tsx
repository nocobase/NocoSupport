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
import { Input } from '#components/ui/input';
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
import { TEAM_LANGUAGES, useLanguageName } from '../languages.js';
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
    readonly customerAgent: CustomerLevel;
    readonly followUp: 'suggest' | 'off';
    readonly grouping: 'suggest' | 'off';
    readonly review: 'on' | 'off';
    readonly insights: 'on' | 'off';
    readonly nextStep: 'on' | 'off';
    readonly translate: 'on' | 'off';
    readonly workingLanguage: string;
    readonly customerTrust: Bar;
  };
}
type CustomerLevel = 'off' | 'test' | 'suggest' | 'auto';
const CUSTOMER_LEVELS: readonly CustomerLevel[] = [
  'off',
  'test',
  'suggest',
  'auto',
];
interface Bar {
  readonly sample: number;
  readonly unchangedPercent: number;
}
/** `GET /supportAgentTrust`: the latest decided customer replies against the saved bar. */
interface Trust extends Bar {
  readonly decided: number;
  readonly unchanged: number;
  readonly met: boolean;
}
/** The bar's bounds, as the server checks them. */
const SAMPLE = { min: 20, max: 500 } as const;
const PERCENT = { min: 70, max: 100 } as const;
/** `GET /supportAgentStats`: how people have answered what was proposed, per action. */
interface ActionStats {
  readonly action:
    | 'addTag'
    | 'setPriority'
    | 'draftReply'
    | 'customerReply'
    | 'followUpReply'
    | 'linkTask'
    | 'requestApproval'
    | 'nextStep';
  readonly pending: number;
  readonly accepted: number;
  readonly edited: number;
  readonly rejected: number;
  readonly expired: number;
  readonly sent: number;
}
/** `GET /supportAgentSkills`: the skill of the library each capability follows. */
interface CapabilitySkill {
  readonly capability:
    | 'triage'
    | 'summary'
    | 'draft'
    | 'reply'
    | 'followUp'
    | 'grouping'
    | 'review'
    | 'insight'
    | 'nextStep'
    | 'translate'
    | 'assistant';
  readonly slug: string;
  readonly skillId: string | null;
  readonly version: number | null;
  readonly edited: boolean;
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
  const trust = useListData<{ data: Trust }>('supportAgentTrust');
  const skills = useListData<{ data: CapabilitySkill[] }>('supportAgentSkills');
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
          trust={trust.data?.data ?? null}
          skills={skills.data?.data ?? []}
          onSaved={() => {
            setting.reload();
            trust.reload();
          }}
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
  trust,
  skills,
  editable,
  onSaved,
}: {
  readonly setting: Setting;
  readonly services: readonly ModelService[];
  readonly stats: readonly ActionStats[];
  readonly trust: Trust | null;
  readonly skills: readonly CapabilitySkill[];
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
  const [followUp, setFollowUp] = useState(setting.values.followUp);
  const [grouping, setGrouping] = useState(setting.values.grouping);
  const [review, setReview] = useState(setting.values.review);
  const [insights, setInsights] = useState(setting.values.insights);
  const [nextStep, setNextStep] = useState(setting.values.nextStep);
  const [translate, setTranslate] = useState(setting.values.translate);
  const [workingLanguage, setWorkingLanguage] = useState(
    setting.values.workingLanguage,
  );
  const languageName = useLanguageName();
  // A language saved before the list changed stays on view, so that saving something else keeps it.
  const languages = TEAM_LANGUAGES.some((tag) => tag === workingLanguage)
    ? [...TEAM_LANGUAGES]
    : [...TEAM_LANGUAGES, workingLanguage];
  const [sample, setSample] = useState(
    String(setting.values.customerTrust.sample),
  );
  const [percent, setPercent] = useState(
    String(setting.values.customerTrust.unchangedPercent),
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

  const bar = {
    sample: Number(sample),
    unchangedPercent: Number(percent),
  };
  const barValid =
    Number.isInteger(bar.sample) &&
    bar.sample >= SAMPLE.min &&
    bar.sample <= SAMPLE.max &&
    Number.isInteger(bar.unchangedPercent) &&
    bar.unchangedPercent >= PERCENT.min &&
    bar.unchangedPercent <= PERCENT.max;
  // Sending is offered once the figures allow it, and kept on view while it is the saved level.
  const mayAuto =
    Boolean(trust?.met) || setting.values.customerAgent === 'auto';

  async function save(): Promise<void> {
    if (enabled && !model) {
      setError(t('agentSettings.modelRequired'));
      return;
    }
    if (!barValid) {
      setError(t('agentSettings.trust.invalid', SAMPLE));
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
          values: {
            enabled,
            model,
            triage,
            summary,
            customerAgent,
            followUp,
            grouping,
            review,
            insights,
            nextStep,
            translate,
            workingLanguage,
            customerTrust: bar,
          },
        },
      });
      toaster.show({ type: 'success', title: t('agentSettings.saved') });
      onSaved();
    } catch (failure: unknown) {
      setError(
        reasonOf(failure) === 'AGENT_MODEL_REQUIRED'
          ? t('agentSettings.modelRequired')
          : reasonOf(failure) === 'AGENT_TRUST_NOT_MET'
            ? t('agentSettings.trust.notMet')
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
                render={<Link to='/models' />}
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
          <FieldLabel htmlFor='agent-language'>
            {t('agentSettings.workingLanguage')}
          </FieldLabel>
          <Select
            value={workingLanguage}
            disabled={!editable}
            items={Object.fromEntries(
              languages.map((tag) => [tag, languageName(tag)]),
            )}
            onValueChange={(value) => {
              if (value) setWorkingLanguage(value);
            }}
          >
            <SelectTrigger id='agent-language' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {languages.map((tag) => (
                  <SelectItem key={tag} value={tag}>
                    {languageName(tag)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {t('agentSettings.workingLanguageHint')}
          </FieldDescription>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-translate'
            disabled={!editable}
            checked={translate === 'on'}
            onCheckedChange={(checked) => setTranslate(checked ? 'on' : 'off')}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-translate'>
              {t('agentSettings.translate')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.translateHint')}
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
            items={Object.fromEntries(
              CUSTOMER_LEVELS.map((level) => [
                level,
                t(`agentSettings.customerLevels.${level}`),
              ]),
            )}
            onValueChange={(value) => {
              const level = CUSTOMER_LEVELS.find((item) => item === value);
              if (level) setCustomerAgent(level);
            }}
          >
            <SelectTrigger id='agent-customer' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {CUSTOMER_LEVELS.map((level) => (
                  <SelectItem
                    key={level}
                    value={level}
                    disabled={level === 'auto' && !mayAuto}
                  >
                    {t(`agentSettings.customerLevels.${level}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {t('agentSettings.customerAgentHint')}
          </FieldDescription>
        </Field>
        <TrustFigures
          trust={trust}
          savedAuto={setting.values.customerAgent === 'auto'}
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <Field>
            <FieldLabel htmlFor='agent-trust-sample'>
              {t('agentSettings.trust.sample')}
            </FieldLabel>
            <Input
              id='agent-trust-sample'
              type='number'
              inputMode='numeric'
              min={SAMPLE.min}
              max={SAMPLE.max}
              disabled={!editable}
              value={sample}
              onChange={(event) => setSample(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor='agent-trust-percent'>
              {t('agentSettings.trust.percent')}
            </FieldLabel>
            <Input
              id='agent-trust-percent'
              type='number'
              inputMode='numeric'
              min={PERCENT.min}
              max={PERCENT.max}
              disabled={!editable}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
            />
          </Field>
          <FieldDescription className='sm:col-span-2'>
            {t('agentSettings.trust.barHint')}
          </FieldDescription>
        </div>
        <Field orientation='horizontal'>
          <Switch
            id='agent-follow-up'
            disabled={!editable}
            checked={followUp === 'suggest'}
            onCheckedChange={(checked) =>
              setFollowUp(checked ? 'suggest' : 'off')
            }
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-follow-up'>
              {t('agentSettings.followUp')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.followUpHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-grouping'
            disabled={!editable}
            checked={grouping === 'suggest'}
            onCheckedChange={(checked) =>
              setGrouping(checked ? 'suggest' : 'off')
            }
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-grouping'>
              {t('agentSettings.grouping')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.groupingHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-review'
            disabled={!editable}
            checked={review === 'on'}
            onCheckedChange={(checked) => setReview(checked ? 'on' : 'off')}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-review'>
              {t('agentSettings.review')}
            </FieldLabel>
            <FieldDescription>{t('agentSettings.reviewHint')}</FieldDescription>
          </div>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-next-step'
            disabled={!editable}
            checked={nextStep === 'on'}
            onCheckedChange={(checked) => setNextStep(checked ? 'on' : 'off')}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-next-step'>
              {t('agentSettings.nextStep')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.nextStepHint')}
            </FieldDescription>
          </div>
        </Field>
        <Field orientation='horizontal'>
          <Switch
            id='agent-insights'
            disabled={!editable}
            checked={insights === 'on'}
            onCheckedChange={(checked) => setInsights(checked ? 'on' : 'off')}
          />
          <div className='flex flex-col gap-1'>
            <FieldLabel htmlFor='agent-insights'>
              {t('agentSettings.insights')}
            </FieldLabel>
            <FieldDescription>
              {t('agentSettings.insightsHint')}
            </FieldDescription>
          </div>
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
                  {row.sent
                    ? ` · ${t('agentSettings.sent', { count: row.sent })}`
                    : null}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
      <SkillList skills={skills} />
    </form>
  );
}

/** Which skill of the library each capability works by, each a way into the library to read or change it. */
function SkillList({
  skills,
}: {
  readonly skills: readonly CapabilitySkill[];
}): ReactElement | null {
  const { t } = useTranslation();
  if (!skills.length) return null;
  return (
    <section className='flex flex-col gap-2'>
      <div className='flex flex-col gap-1'>
        <h2 className='text-sm font-medium'>
          {t('agentSettings.skills.title')}
        </h2>
        <p className='text-sm text-muted-foreground'>
          {t('agentSettings.skills.hint')}
        </p>
      </div>
      <dl className='flex flex-col divide-y rounded-lg border text-sm'>
        {skills.map((row) => (
          <div
            key={row.capability}
            className='flex items-center justify-between gap-4 px-3 py-2'
          >
            <dt>
              {row.capability === 'assistant'
                ? t('agentSettings.skills.assistant')
                : t(`agentRuns.capabilities.${row.capability}`)}
            </dt>
            <dd className='flex min-w-0 items-center gap-2 text-muted-foreground'>
              {row.skillId ? (
                <>
                  <Link
                    to={`/skills/${encodeURIComponent(row.skillId)}`}
                    className='truncate font-mono text-xs text-foreground underline-offset-4 hover:underline'
                  >
                    {row.slug}
                  </Link>
                  <span className='shrink-0 tabular-nums'>
                    {t('agentSettings.skills.version', {
                      version: row.version,
                    })}
                  </span>
                  <span className='shrink-0'>
                    {row.edited
                      ? t('agentSettings.skills.edited')
                      : t('agentSettings.skills.shipped')}
                  </span>
                </>
              ) : (
                <span title={row.slug}>
                  {t('agentSettings.skills.notInLibrary')}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Where the customer agent stands against its bar: what sending directly needs, and whether it has it. */
function TrustFigures({
  trust,
  savedAuto,
}: {
  readonly trust: Trust | null;
  readonly savedAuto: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!trust) return null;
  const percent = trust.decided
    ? Math.round((trust.unchanged / trust.decided) * 100)
    : 0;
  return (
    <div className='flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm'>
      <p className='font-medium'>
        {trust.met
          ? t('agentSettings.trust.met')
          : savedAuto
            ? t('agentSettings.trust.fellBack')
            : t('agentSettings.trust.notYet')}
      </p>
      <p className='text-muted-foreground tabular-nums'>
        {trust.decided
          ? t('agentSettings.trust.figures', {
              decided: trust.decided,
              unchanged: trust.unchanged,
              percent,
            })
          : t('agentSettings.trust.none')}
      </p>
      <p className='text-muted-foreground'>
        {t('agentSettings.trust.needs', {
          sample: trust.sample,
          percent: trust.unchangedPercent,
        })}
      </p>
    </div>
  );
}
