import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Settings2Icon } from 'lucide-react';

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
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import { TEAM_LANGUAGES, useLanguageName } from '../languages.js';
import { LoadError } from '../load-error.js';
import { settingsCard, twoColumnFields } from '../settings-layout.js';
import {
  CapabilityFacts,
  type Capability,
  type SkillPlace,
} from './capability-facts.js';
import { FormSkeleton } from '../skeletons.js';

interface ModelRef {
  readonly modelService: string;
  readonly model: string;
}
interface Setting {
  readonly version: number;
  readonly values: {
    readonly enabled: boolean;
    /** What the team's agents should know of the company, products and policies; absent from an older server. */
    readonly background?: string;
    readonly model: ModelRef | null;
    /** On, it sets a new ticket's tags and priority itself. A server from before that may still say `suggest`. */
    readonly triage: 'auto' | 'suggest' | 'off';
    readonly customerAgent: CustomerLevel;
    readonly followUp: 'suggest' | 'off';
    readonly grouping: 'suggest' | 'off';
    readonly review: 'on' | 'off';
    readonly insights: 'on' | 'off';
    readonly nextStep: 'on' | 'off';
    /** Absent from an older server, which does not investigate. */
    readonly investigation?: 'on' | 'off';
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
/** The background's limit, as the server checks it. */
const BACKGROUND_MAX = 4000;
/** `GET /supportAgentStats`: how people have answered what was proposed, per action. */
interface ActionStats {
  readonly action:
    | 'addTag'
    | 'setPriority'
    | 'draftReply'
    | 'customerReply'
    | 'followUpReply'
    | 'linkTask'
    | 'maybeSame'
    | 'requestApproval'
    | 'nextStep';
  readonly pending: number;
  readonly accepted: number;
  readonly edited: number;
  readonly rejected: number;
  readonly expired: number;
  readonly sent: number;
}
/** What triage sets on a ticket without asking: judged by how much of it stays, not by who accepted it. */
const SET_DIRECTLY: ReadonlySet<string> = new Set(['addTag', 'setPriority']);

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

/** A card of the page, saved on its own. */
type Card = 'basics' | 'team' | 'customer' | 'reports';

/**
 * Route `/agent-settings`: whether the agents are on, and which model they use. Laid out as a channel's settings page
 * is: a card for each part, the basics first, the customer agent's bar to set only while it works. Each card saves its
 * own settings over what is saved, leaving what is being changed in the others as it is.
 */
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
  // Where each skill is in the library, to link what an agent does to its method; without it they are named unlinked.
  const skills = useListData<{ data: SkillPlace[] }>('supportAgentSkills');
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
        // Read once: a card's save keeps the rest of the page as it is being changed.
        <Form
          setting={setting.data.data}
          services={services.data.data}
          editable={can.can}
          stats={stats.data?.data ?? []}
          trust={trust.data?.data ?? null}
          places={skills.data?.data ?? []}
          onSaved={() => trust.reload()}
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
  places,
  editable,
  onSaved,
}: {
  readonly setting: Setting;
  readonly services: readonly ModelService[];
  readonly stats: readonly ActionStats[];
  readonly trust: Trust | null;
  readonly places: readonly SkillPlace[];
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
  const [background, setBackground] = useState(setting.values.background ?? '');
  const [triage, setTriage] = useState(setting.values.triage);
  const [customerAgent, setCustomerAgent] = useState(
    setting.values.customerAgent,
  );
  const [followUp, setFollowUp] = useState(setting.values.followUp);
  const [grouping, setGrouping] = useState(setting.values.grouping);
  const [review, setReview] = useState(setting.values.review);
  const [insights, setInsights] = useState(setting.values.insights);
  const [nextStep, setNextStep] = useState(setting.values.nextStep);
  const [investigation, setInvestigation] = useState(
    setting.values.investigation ?? 'on',
  );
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
  // What is saved, as the last save answered: each card saves over it, with its version.
  const [saved, setSaved] = useState(setting);
  const [errors, setErrors] = useState<Partial<Record<Card, string>>>({});
  const [busy, setBusy] = useState<Card | null>(null);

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
  const mayAuto = Boolean(trust?.met) || saved.values.customerAgent === 'auto';
  /** Under what an agent does: the skill it follows, how it is carried out and when it runs. */
  const facts = (capability: Capability): ReactElement => (
    <CapabilityFacts capability={capability} places={places} />
  );

  // Off, the customer agent has no bar to set: the saved one goes back as it is.
  const customerWorks = customerAgent !== 'off';
  // What each card holds, as it would be saved.
  const cards = {
    basics: { enabled, model, workingLanguage, background },
    team: { triage, translate, nextStep, investigation, followUp, grouping },
    customer: {
      customerAgent,
      customerTrust: customerWorks ? bar : saved.values.customerTrust,
    },
    reports: { review, insights },
  } satisfies Record<Card, Partial<Setting['values']>>;
  const changed = (card: Card): boolean =>
    Object.entries(cards[card]).some(
      ([key, value]) =>
        JSON.stringify(value) !==
        JSON.stringify(
          saved.values[key as keyof Setting['values']] ??
            // Saved before there was a background or an investigation: none, and on, as the server reads them.
            (key === 'background'
              ? ''
              : key === 'investigation'
                ? 'on'
                : undefined),
        ),
    );
  const failed = (card: Card, message: string | undefined) =>
    setErrors((current) => ({ ...current, [card]: message }));

  async function save(card: Card): Promise<void> {
    if (card === 'basics' && enabled && !model) {
      failed(card, t('agentSettings.modelRequired'));
      return;
    }
    if (card === 'customer' && customerWorks && !barValid) {
      failed(card, t('agentSettings.trust.invalid', SAMPLE));
      return;
    }
    failed(card, undefined);
    setBusy(card);
    try {
      const { data } = await api.request<{ data: Setting }>({
        path: 'supportSettings/agent',
        method: 'PUT',
        json: {
          version: saved.version,
          values: { ...saved.values, ...cards[card] },
        },
      });
      setSaved(data);
      toaster.show({ type: 'success', title: t('agentSettings.saved') });
      onSaved();
    } catch (failure: unknown) {
      failed(
        card,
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
      setBusy(null);
    }
  }
  // A card as a form of its own, with its Save.
  const cardProps = (card: Card) => ({
    card,
    editable,
    busy: busy === card,
    changed: changed(card),
    error: errors[card],
    onSave: () => void save(card),
  });

  return (
    <>
      <CardForm
        {...cardProps('basics')}
        title={t('agentSettings.sections.basics')}
        // Whether the agents are on is the card's own switch, on its heading, with what turning it on means under the
        // title; below are the two things every capability shares, the model and the language, side by side.
        hint={t('agentSettings.enabledHint')}
        action={
          <div className='flex shrink-0 items-center gap-2'>
            <FieldLabel htmlFor='agent-enabled'>
              {t('agentSettings.enabled')}
            </FieldLabel>
            <Switch
              id='agent-enabled'
              disabled={!editable}
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>
        }
      >
        <FieldGroup className={twoColumnFields}>
          <Field>
            <FieldLabel htmlFor='agent-model'>
              {t('agentSettings.model')}
            </FieldLabel>
            {/* Where the models come from, beside the one chosen: Models has no sidebar entry, this is its way in. */}
            <div className='flex items-center gap-2'>
              <Select
                value={model ? refKey(model) : ''}
                disabled={!editable || !Object.keys(items).length}
                items={items}
                onValueChange={(value) => setModel(value ? refOf(value) : null)}
              >
                <SelectTrigger id='agent-model' className='min-w-0 flex-1'>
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
              {manages.can ? (
                <Button
                  variant='outline'
                  nativeButton={false}
                  render={<Link to='/models' />}
                >
                  <Settings2Icon data-icon='inline-start' />
                  {t('agentSettings.manageModels')}
                </Button>
              ) : null}
            </div>
            <FieldDescription>
              {options.length
                ? t('agentSettings.modelHint')
                : t('agentSettings.noModels')}
            </FieldDescription>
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
          {/* The whole row: a few paragraphs about the company, read by every agent working for the team. */}
          <Field className='sm:col-span-2'>
            <FieldLabel htmlFor='agent-background'>
              {t('agentSettings.background')}
            </FieldLabel>
            <Textarea
              id='agent-background'
              className='min-h-28'
              value={background}
              maxLength={BACKGROUND_MAX}
              disabled={!editable}
              placeholder={t('agentSettings.backgroundPlaceholder')}
              aria-describedby='agent-background-hint agent-background-count'
              onChange={(event) => setBackground(event.target.value)}
            />
            <div className='flex items-start justify-between gap-3'>
              <FieldDescription id='agent-background-hint'>
                {t('agentSettings.backgroundHint')}
              </FieldDescription>
              <FieldDescription
                id='agent-background-count'
                className='shrink-0 tabular-nums'
              >
                {t('agentSettings.backgroundCount', {
                  count: background.length,
                  max: BACKGROUND_MAX,
                })}
              </FieldDescription>
            </div>
          </Field>
        </FieldGroup>
      </CardForm>
      <CardForm
        {...cardProps('team')}
        title={t('agentSettings.sections.team')}
        hint={t('agentSettings.sections.teamHint')}
      >
        <FieldGroup className={capabilityCards}>
          <SwitchField
            id='agent-triage'
            label={t('agentSettings.triage')}
            hint={t('agentSettings.triageHint')}
            facts={facts('triage')}
            checked={triage !== 'off'}
            disabled={!editable}
            onChange={(checked) => setTriage(checked ? 'auto' : 'off')}
          />
          {/* Beside triage, which it follows on every new ticket. */}
          <SwitchField
            id='agent-grouping'
            label={t('agentSettings.grouping')}
            hint={t('agentSettings.groupingHint')}
            facts={facts('grouping')}
            checked={grouping === 'suggest'}
            disabled={!editable}
            onChange={(checked) => setGrouping(checked ? 'suggest' : 'off')}
          />
          {/* After the two it follows on a new ticket, in the order they run: it reads the tags and the group they leave. */}
          <SwitchField
            id='agent-investigation'
            label={t('agentSettings.investigation')}
            hint={t('agentSettings.investigationHint')}
            facts={facts('investigation')}
            checked={investigation === 'on'}
            disabled={!editable}
            onChange={(checked) => setInvestigation(checked ? 'on' : 'off')}
          />
          {/* Translating is one of the things the agents do on a ticket, so it is switched with them, after triage:
              both act on a message as it arrives. One setting, `translate`, covers the customer's messages into the
              team's language, a reply into the customer's, and finding the customer's language, which the name and
              the hint say together. */}
          <SwitchField
            id='agent-translate'
            label={t('agentSettings.translate')}
            hint={t('agentSettings.translateHint')}
            facts={facts('translate')}
            checked={translate === 'on'}
            disabled={!editable}
            onChange={(checked) => setTranslate(checked ? 'on' : 'off')}
          />
          <SwitchField
            id='agent-next-step'
            label={t('agentSettings.nextStep')}
            hint={t('agentSettings.nextStepHint')}
            facts={facts('nextStep')}
            checked={nextStep === 'on'}
            disabled={!editable}
            onChange={(checked) => setNextStep(checked ? 'on' : 'off')}
          />
          <SwitchField
            id='agent-follow-up'
            label={t('agentSettings.followUp')}
            hint={t('agentSettings.followUpHint')}
            facts={facts('followUp')}
            checked={followUp === 'suggest'}
            disabled={!editable}
            onChange={(checked) => setFollowUp(checked ? 'suggest' : 'off')}
          />
        </FieldGroup>
      </CardForm>
      <CardForm
        {...cardProps('customer')}
        title={t('agentSettings.sections.customer')}
        hint={t('agentSettings.customerAgentHint')}
      >
        <div className='rounded-lg border bg-muted/40 px-4 py-3'>
          {facts('customerAgent')}
        </div>
        <FieldGroup className={twoColumnFields}>
          <Field>
            <FieldLabel htmlFor='agent-customer'>
              {t('agentSettings.customerMode')}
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
          </Field>
          {/* Whether it may send directly, shown even while it is off: it says why sending is not offered yet. */}
          <TrustFigures
            trust={trust}
            savedAuto={saved.values.customerAgent === 'auto'}
          />
          {customerWorks ? (
            <>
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
              <FieldDescription>
                {t('agentSettings.trust.barHint')}
              </FieldDescription>
            </>
          ) : null}
        </FieldGroup>
      </CardForm>
      <CardForm
        {...cardProps('reports')}
        title={t('agentSettings.sections.reports')}
        hint={t('agentSettings.sections.reportsHint')}
      >
        <FieldGroup className={capabilityCards}>
          <SwitchField
            id='agent-review'
            label={t('agentSettings.review')}
            hint={t('agentSettings.reviewHint')}
            facts={facts('review')}
            checked={review === 'on'}
            disabled={!editable}
            onChange={(checked) => setReview(checked ? 'on' : 'off')}
          />
          <SwitchField
            id='agent-insights'
            label={t('agentSettings.insights')}
            hint={t('agentSettings.insightsHint')}
            facts={facts('insights')}
            checked={insights === 'on'}
            disabled={!editable}
            onChange={(checked) => setInsights(checked ? 'on' : 'off')}
          />
        </FieldGroup>
      </CardForm>
      <section className={settingsCard}>
        <SectionHeading
          title={t('agentSettings.acceptance')}
          hint={t('agentSettings.sections.acceptanceHint')}
        />
        <dl className='flex flex-col divide-y rounded-lg border text-sm'>
          {stats.map((row) => {
            const decided = row.accepted + row.edited + row.rejected;
            // Triage sets a tag or a priority itself, so nobody accepts one: what tells how it did is how much of
            // what it set a person left alone. A row a person took back is `rejected`; the rest still stand
            // (`sent`, or accepted from when triage only proposed).
            const set = decided + row.sent;
            const kept = set - row.rejected;
            return (
              <div
                key={row.action}
                className='flex items-center justify-between gap-4 px-3 py-2'
              >
                <dt>{t(`agentSettings.actions.${row.action}`)}</dt>
                <dd className='text-muted-foreground tabular-nums'>
                  {SET_DIRECTLY.has(row.action) ? (
                    set ? (
                      `${t('agentSettings.keptRate', {
                        percent: Math.round((kept / set) * 100),
                      })} · ${t('agentSettings.kept', {
                        set,
                        kept,
                        changed: row.rejected,
                      })}`
                    ) : (
                      t('agentSettings.noDecisions')
                    )
                  ) : row.action === 'linkTask' ? (
                    // What the look for the same problem judged holds until a person takes its ticket out, as what
                    // triage set does: nobody accepts one by a click, and none waits to be accepted.
                    decided ? (
                      `${t('agentSettings.groupedRate', {
                        percent: Math.round((row.accepted / decided) * 100),
                      })} · ${t('agentSettings.grouped', {
                        total: decided,
                        held: row.accepted,
                        rejected: row.rejected,
                      })}`
                    ) : (
                      t('agentSettings.noDecisions')
                    )
                  ) : row.action === 'maybeSame' ? (
                    // What the look was not sure of, by how people answered: the share that was the same problem
                    // after all says how much the look, which groups only what it is sure of, leaves out.
                    decided || row.pending ? (
                      `${
                        decided
                          ? `${t('agentSettings.doubtedRate', {
                              percent: Math.round(
                                (row.accepted / decided) * 100,
                              ),
                            })} · `
                          : ''
                      }${t('agentSettings.doubted', {
                        total: decided,
                        same: row.accepted,
                        apart: row.rejected,
                        pending: row.pending,
                      })}`
                    ) : (
                      t('agentSettings.noDecisions')
                    )
                  ) : (
                    <>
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
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </>
  );
}

/** A card's title, with a line on what its settings are for under it. */
function SectionHeading({
  id,
  title,
  hint,
}: {
  readonly id?: string;
  readonly title: string;
  readonly hint?: string;
}): ReactElement {
  return (
    <div className='flex flex-col gap-1'>
      <h2 id={id} className='text-base font-medium'>
        {title}
      </h2>
      {hint ? <p className='text-sm text-muted-foreground'>{hint}</p> : null}
    </div>
  );
}

/**
 * A card that saves its own settings: named by its title, with its error and its Save at its foot, as a channel's
 * settings card has them. Save waits for a change.
 */
function CardForm({
  card,
  title,
  hint,
  action,
  editable,
  busy,
  changed,
  error,
  onSave,
  children,
}: {
  readonly card: Card;
  readonly title: string;
  readonly hint?: string;
  /** At the end of the heading's row, such as the switch that turns the whole card's subject on. */
  readonly action?: ReactNode;
  readonly editable: boolean;
  readonly busy: boolean;
  readonly changed: boolean;
  readonly error: string | undefined;
  readonly onSave: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const titleId = `agent-${card}-title`;
  return (
    <form
      noValidate
      aria-labelledby={titleId}
      className={settingsCard}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      {action ? (
        <div className='flex items-start justify-between gap-4'>
          <SectionHeading id={titleId} title={title} hint={hint} />
          {action}
        </div>
      ) : (
        <SectionHeading id={titleId} title={title} hint={hint} />
      )}
      {children}
      {error ? <FieldError errors={[{ message: error }]} /> : null}
      {editable ? (
        <div>
          <Button type='submit' disabled={busy || !changed}>
            {busy ? <Spinner data-icon='inline-start' /> : null}
            {t('agentSettings.save')}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

/** The things the agents do, each a card of its own, two to a row from small screens up. */
const capabilityCards = 'grid gap-4 sm:grid-cols-2';

/**
 * One thing the agents do, on or off, as a card in two parts: its name with the switch at the end of the same line and
 * what it does under them; then, set apart at the card's foot, what it rests on (its skill, how it is carried out,
 * when it runs). The upper part takes the room left, so the feet of two cards in a row line up whatever their hints.
 */
function SwitchField({
  id,
  label,
  hint,
  facts,
  checked,
  disabled,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  /** Its skill, how it is carried out and when it runs, under the hint. */
  readonly facts?: ReactNode;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactElement {
  return (
    <div className='flex h-full flex-col overflow-hidden rounded-lg border'>
      <div className='flex flex-1 flex-col gap-1.5 p-4'>
        <Field
          orientation='horizontal'
          className='items-center justify-between gap-3'
        >
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Switch
            id={id}
            disabled={disabled}
            checked={checked}
            onCheckedChange={onChange}
          />
        </Field>
        <FieldDescription>{hint}</FieldDescription>
      </div>
      {facts ? (
        <div className='border-t bg-muted/40 px-4 py-3'>{facts}</div>
      ) : null}
    </div>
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
