import { useApiClient, useToaster } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { BrainCircuitIcon, Settings2Icon } from 'lucide-react';
import { cn } from 'cn';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { StatusBadge } from '#components/status-badge';
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '#components/ui/alert';
import { Button } from '#components/ui/button';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '#components/ui/field';
import { Input } from '#components/ui/input';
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
import { Textarea } from '#components/ui/textarea';
import { useListData } from '#hooks/use-list-data';

import { reasonOf, statusOf } from '../errors.js';
import type { ActionStats } from './results-types.js';
import { TEAM_LANGUAGES, useLanguageName } from '../languages.js';
import { ConfirmSwitch } from '../confirm-switch.js';
import { LoadError } from '../load-error.js';
import { twoColumnFields, settingsPage } from '../settings-layout.js';
import { SELECT_CONTENT } from '../tickets/filter-select.js';
import {
  CapabilityFacts,
  CapabilityIcon,
  type Capability,
  type SkillEvalSet,
  type SkillPlace,
} from './capability-facts.js';
import { FormSkeleton } from '../skeletons.js';
import { FormFailure } from '../form-failure.js';
import { useSettingsLeave } from '../../settings/hooks.js';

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
    /** The name its replies sent directly go under; absent from an older server. */
    readonly customerAgentName?: string;
    readonly grouping: 'suggest' | 'off';
    readonly insights: 'on' | 'off';
    readonly nextStep: 'on' | 'off';
    /** Absent from an older server, which does not investigate. */
    readonly investigation?: 'on' | 'off';
    /** Absent from an older server, where drafting is always on. */
    readonly draft?: 'on' | 'off';
    /** Absent from an older server, where advice on a gap is always on. */
    readonly gapAdvice?: 'on' | 'off';
    /** Absent from an older server, where the assistant is on whenever the agents are. */
    readonly assistant?: 'on' | 'off';
    readonly translate: 'on' | 'off';
    readonly workingLanguage: string;
    readonly customerTrust: Bar;
  };
}
// Off, on trial (`suggest`: its drafts wait in the reply box for a person to send), or sending by itself.
type CustomerLevel = 'off' | 'suggest' | 'auto';
const CUSTOMER_LEVELS: readonly CustomerLevel[] = ['off', 'suggest', 'auto'];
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
/**
 * `GET /api/agents/models`: the enabled services with their chat models, each labelled with its Chat Agent's name,
 * which names the service too unless an administrator renamed it. The service itself comes by key, without a title.
 */
interface ModelService {
  readonly name: string;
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
type Card = 'basics' | 'capabilities';

/**
 * Route `/agent-settings`: one agent, and what it can do. Laid out as a channel's settings page is: the basics every
 * capability shares (whether it is on, its model, its language, the background), then the capabilities as one list,
 * each switched by itself. Replying to the customer is one of them, marked as the one that faces the customer, with
 * its bar to set only while it works. Each card saves its own settings over what is saved, leaving what is being
 * changed in the other as it is.
 */
export default function AgentSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const can = useCan({
    resource: { type: 'resource', id: 'support.agent' },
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
  // The eval sets, to say under what an agent does which set checks it; without them the row stays empty.
  const evalSets = useListData<{ data: SkillEvalSet[] }>('supportEvalSets');
  const failure = setting.error ?? services.error;
  // The page's heading, with the agent's switch at its end once the settings are read.
  const heading = (actions?: ReactNode): ReactElement => (
    <PageHeader
      title={t('agentSettings.title')}
      description={t('agentSettings.description')}
      // The page is one column already (`settingsPage`): the description runs its width, as the parts under it do.
      wideDescription
      actions={actions}
    />
  );
  return (
    <PageContainer className={settingsPage}>
      {failure || !setting.data || !services.data ? heading() : null}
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
          heading={heading}
          setting={setting.data.data}
          services={services.data.data}
          editable={can.can}
          stats={stats.data?.data ?? []}
          trust={trust.data?.data ?? null}
          places={skills.data?.data ?? []}
          evalSets={evalSets.data?.data}
          onSaved={() => trust.reload()}
        />
      ) : (
        <FormSkeleton />
      )}
      {/* A capability's page of results covers this one, which keeps what was typed. */}
      <Outlet />
    </PageContainer>
  );
}

function Form({
  heading,
  setting,
  services,
  stats,
  trust,
  places,
  evalSets,
  editable,
  onSaved,
}: {
  readonly heading: (actions?: ReactNode) => ReactElement;
  readonly setting: Setting;
  readonly services: readonly ModelService[];
  readonly stats: readonly ActionStats[];
  readonly trust: Trust | null;
  readonly places: readonly SkillPlace[];
  readonly evalSets: readonly SkillEvalSet[] | undefined;
  readonly editable: boolean;
  readonly onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const manages = useCan({
    resource: { type: 'resource', id: 'agents.services' },
    action: 'read',
  });
  const [model, setModel] = useState(setting.values.model);
  const [background, setBackground] = useState(setting.values.background ?? '');
  const [triage, setTriage] = useState(setting.values.triage);
  const [customerAgent, setCustomerAgent] = useState(
    setting.values.customerAgent,
  );
  const [customerAgentName, setCustomerAgentName] = useState(
    setting.values.customerAgentName ?? '',
  );
  const [grouping, setGrouping] = useState(setting.values.grouping);
  const [insights, setInsights] = useState(setting.values.insights);
  const [nextStep, setNextStep] = useState(setting.values.nextStep);
  const [draft, setDraft] = useState(setting.values.draft ?? 'on');
  const [gapAdvice, setGapAdvice] = useState(setting.values.gapAdvice ?? 'on');
  const [assistant, setAssistant] = useState(setting.values.assistant ?? 'on');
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
      label: option.label,
    })),
  );
  // Still shown once its service is gone or turned off, so that saving something else does not quietly change it.
  const items = Object.fromEntries(
    options.map(({ key, label }) => [key, label]),
  );
  if (model && !items[refKey(model)]) items[refKey(model)] = model.model;
  // The model saved, if a service still offers it: one whose service was turned off or removed answers nothing.
  const savedModel = saved.values.model;
  const usable = savedModel
    ? options.some(({ key }) => key === refKey(savedModel))
    : false;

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
  /**
   * Under what an agent does: the skill it follows, how it is carried out, when it runs and, where people answer its
   * work, how they have answered it.
   */
  const facts = (capability: Capability, description: string): ReactElement => (
    <CapabilityFacts
      capability={capability}
      description={description}
      places={places}
      sets={evalSets}
      stats={stats}
    />
  );

  // Off, replying to the customer has no bar to set: the saved one goes back as it is.
  const customerWorks = customerAgent !== 'off';
  // What each card holds, as it would be saved.
  const cards = {
    basics: { model, workingLanguage, background },
    capabilities: {
      triage,
      translate,
      nextStep,
      investigation,
      draft,
      gapAdvice,
      assistant,
      grouping,
      customerAgent,
      customerAgentName: customerAgentName.trim(),
      customerTrust: customerWorks ? bar : saved.values.customerTrust,
      insights,
    },
  } satisfies Record<Card, Partial<Setting['values']>>;
  const changed = (card: Card): boolean =>
    Object.entries(cards[card]).some(
      ([key, value]) =>
        JSON.stringify(value) !==
        JSON.stringify(
          saved.values[key as keyof Setting['values']] ??
            // Saved before there was a background or an investigation: none, and on, as the server reads them.
            (key === 'background' || key === 'customerAgentName'
              ? ''
              : key === 'investigation' ||
                  key === 'draft' ||
                  key === 'gapAdvice' ||
                  key === 'assistant'
                ? 'on'
                : undefined),
        ),
    );
  // Either part with changes asks before the page is left, by the menu, browser back or a reload (T3.9).
  const leave = useSettingsLeave(
    changed('basics') || changed('capabilities'),
    busy !== null,
  );
  const failed = (card: Card, message: string | undefined) =>
    setErrors((current) => ({ ...current, [card]: message }));
  /** Why a save was refused, in the reader's words. */
  const refusal = (failure: unknown): string =>
    reasonOf(failure) === 'AGENT_MODEL_REQUIRED'
      ? t('agentSettings.modelRequired')
      : reasonOf(failure) === 'AGENT_TRUST_NOT_MET'
        ? t('agentSettings.trust.notMet')
        : statusOf(failure) === 409
          ? t('agentSettings.changed')
          : statusOf(failure) === 403
            ? t('support.saveError.forbidden')
            : t('supportEdit.saveFailed');

  async function save(card: Card): Promise<void> {
    if (card === 'capabilities' && customerWorks && !barValid) {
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
      failed(card, refusal(failure));
    } finally {
      setBusy(null);
    }
  }
  /**
   * Turns the agent on or off, at once and by itself: the switch stands on the page's heading, away from any Save, and
   * what is being changed in the parts below stays as it is. A model chosen below and not saved yet goes with turning
   * on; with none it may still be on, and the banner says nothing works until one is chosen.
   */
  async function turn(next: boolean): Promise<void> {
    const chosen = saved.values.model ?? model;
    failed('basics', undefined);
    try {
      const { data } = await api.request<{ data: Setting }>({
        path: 'supportSettings/agent',
        method: 'PUT',
        json: {
          version: saved.version,
          values: {
            ...saved.values,
            enabled: next,
            ...(next && chosen ? { model: chosen } : {}),
          },
        },
      });
      setSaved(data);
      toaster.show({ type: 'success', title: t('agentSettings.saved') });
      onSaved();
    } catch (failure: unknown) {
      toaster.show({ type: 'error', title: refusal(failure) });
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
      {heading(
        // The switch for the whole agent, so on the page's own heading and not in a part of it: it applies at once,
        // and asks before turning everything the agent does off.
        <div className='flex items-center gap-2'>
          <FieldLabel htmlFor='agent-enabled'>
            {t('agentSettings.enabled')}
          </FieldLabel>
          <ConfirmSwitch
            id='agent-enabled'
            editable={editable}
            checked={saved.values.enabled}
            confirmOff={{
              title: t('agentSettings.turnOff.title'),
              description: t('agentSettings.turnOff.description'),
              action: t('agentSettings.turnOff.confirm'),
            }}
            onChange={turn}
          />
        </div>,
      )}
      {/* On by default, but nothing works until a model is chosen that a service offers: said over the parts, with the
          way to the model services for whoever may set them up. */}
      {usable ? null : (
        <Alert className='mb-6 border-(--status-warning)/25 bg-(--status-warning-background) *:[svg]:text-(--status-warning)'>
          <BrainCircuitIcon />
          <AlertTitle>
            {savedModel
              ? t('agentSettings.noModel.unavailable')
              : t('agentSettings.noModel.title')}
          </AlertTitle>
          <AlertDescription>
            {options.length
              ? t('agentSettings.noModel.choose')
              : t('agentSettings.noModel.add')}
          </AlertDescription>
          {manages.can && !options.length ? (
            <AlertAction>
              <Button
                variant='outline'
                nativeButton={false}
                render={<Link to='/settings/models' />}
              >
                {t('agentSettings.noModel.configure')}
              </Button>
            </AlertAction>
          ) : null}
        </Alert>
      )}
      <div className='divide-y border-t'>
        <CardForm
          {...cardProps('basics')}
          title={t('agentSettings.sections.basics')}
        >
          {/* The fields stand on the page's own ground, with no card under them, so each is given the card's white. */}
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
                  onValueChange={(value) =>
                    setModel(value ? refOf(value) : null)
                  }
                >
                  <SelectTrigger
                    id='agent-model'
                    className='min-w-0 flex-1 bg-card'
                  >
                    <SelectValue placeholder={t('agentSettings.chooseModel')} />
                  </SelectTrigger>
                  <SelectContent>
                    {services.map((service) => (
                      <SelectGroup key={service.name}>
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
                    render={<Link to='/settings/models' />}
                  >
                    <Settings2Icon data-icon='inline-start' />
                    {t('agentSettings.manageModels')}
                  </Button>
                ) : null}
              </div>
              {/* One line: where a ticket's content goes, said with the model whose provider it goes to; or, with no model
                  to choose, where one comes from. That the list holds only enabled services' chat models is not said: the way
                  to manage them stands beside it. */}
              <FieldDescription>
                {options.length
                  ? t('agentSettings.enabledHint')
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
                <SelectTrigger id='agent-language' className='w-full bg-card'>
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
                className='min-h-28 bg-card'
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
          {...cardProps('capabilities')}
          title={t('agentSettings.sections.capabilities')}
        >
          <FieldGroup className={capabilityCards}>
            <SwitchField
              id='agent-triage'
              label={t('agentSettings.triage')}
              capability='triage'
              facts={facts('triage', t('agentSettings.triageHint'))}
              checked={triage !== 'off'}
              disabled={!editable}
              onChange={(checked) => setTriage(checked ? 'auto' : 'off')}
            />
            {/* Beside triage, which it follows on every new ticket. */}
            <SwitchField
              id='agent-grouping'
              label={t('agentSettings.grouping')}
              capability='grouping'
              facts={facts('grouping', t('agentSettings.groupingHint'))}
              checked={grouping === 'suggest'}
              disabled={!editable}
              onChange={(checked) => setGrouping(checked ? 'suggest' : 'off')}
            />
            {/* After the two it follows on a new ticket, in the order they run: it reads the tags and the group they leave. */}
            <SwitchField
              id='agent-investigation'
              label={t('agentSettings.investigation')}
              capability='investigation'
              facts={facts(
                'investigation',
                t('agentSettings.investigationHint'),
              )}
              checked={investigation === 'on'}
              disabled={!editable}
              onChange={(checked) => setInvestigation(checked ? 'on' : 'off')}
            />
            <SwitchField
              id='agent-next-step'
              label={t('agentSettings.nextStep')}
              capability='nextStep'
              facts={facts('nextStep', t('agentSettings.nextStepHint'))}
              checked={nextStep === 'on'}
              disabled={!editable}
              onChange={(checked) => setNextStep(checked ? 'on' : 'off')}
            />
            {/* A colleague's own conversation on a ticket, asked there as a draft is, before it: a card of its own,
              switched, since 2026-11-30. */}
            <SwitchField
              id='agent-assistant'
              label={t('agentSettings.assistant')}
              capability='assistant'
              facts={facts('assistant', t('agentSettings.assistantHint'))}
              checked={assistant === 'on'}
              disabled={!editable}
              onChange={(checked) => setAssistant(checked ? 'on' : 'off')}
            />
            {/* Asked for on a ticket, and only then; switched so that a team can keep from using it (2026-11-30). */}
            <SwitchField
              id='agent-draft'
              label={t('agentSettings.draft')}
              capability='draft'
              facts={facts('draft', t('agentSettings.draftHint'))}
              checked={draft === 'on'}
              disabled={!editable}
              onChange={(checked) => setDraft(checked ? 'on' : 'off')}
            />
            {/* What the two that write to the customer could not answer, noted as knowledge gaps, and advice on filling
              each, asked for on the Knowledge gaps page: switched as a draft is. Before translating, at the user's
              request (2026-11-30). */}
            <SwitchField
              id='agent-gap-advice'
              label={t('agentSettings.gapAdvice')}
              capability='gapAdvice'
              facts={facts('gapAdvice', t('agentSettings.gapAdviceHint'))}
              checked={gapAdvice === 'on'}
              disabled={!editable}
              onChange={(checked) => setGapAdvice(checked ? 'on' : 'off')}
            />
            {/* Translating is one of the things the agents do on a ticket, so it is switched with them, after the two
              that write to the customer, a draft and the reply sent by itself, both of which it serves: they are
              written in the language it finds. One setting, `translate`, covers the
              customer's messages into the team's language, a reply into the customer's, and finding the customer's
              language, which the name and the hint say together. */}
            <SwitchField
              id='agent-translate'
              label={t('agentSettings.translate')}
              capability='translate'
              facts={facts('translate', t('agentSettings.translateHint'))}
              checked={translate === 'on'}
              disabled={!editable}
              onChange={(checked) => setTranslate(checked ? 'on' : 'off')}
            />
            {/* The one that runs on a clock and reports to the team. */}
            <SwitchField
              id='agent-insights'
              label={t('agentSettings.insights')}
              capability='insights'
              facts={facts('insights', t('agentSettings.insightsHint'))}
              checked={insights === 'on'}
              disabled={!editable}
              onChange={(checked) => setInsights(checked ? 'on' : 'off')}
            />
            {/* The one capability that faces the customer, last and across the list's two columns (at the user's
              request, 2026-11-30): a level in place of a switch, since between off and sending by itself it can try
              or draft, and its second part side by side, what it is on the left and on the right what only it has, its
              sender's name and the bar that sending by itself has to meet. On a phone they stack. */}
            <div className='grid overflow-hidden rounded-lg border bg-card sm:col-span-2'>
              <div className='flex flex-wrap items-center justify-between gap-3 px-4 py-3'>
                <div className='flex min-w-0 items-center gap-2.5'>
                  <CapabilityIcon capability='customerAgent' />
                  <FieldLabel htmlFor='agent-customer' className='text-base'>
                    {t('agentSettings.customerAgent')}
                  </FieldLabel>
                  {/* The one mark of its kind on the page, in the tint its icon has: an outline alone read as a
                      button. */}
                  <StatusBadge tone='info'>
                    {t('agentSettings.customerFacing')}
                  </StatusBadge>
                </div>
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
                    const level = CUSTOMER_LEVELS.find(
                      (item) => item === value,
                    );
                    if (level) setCustomerAgent(level);
                  }}
                >
                  {/* As wide as the level chosen, whose brackets say what it does: a fixed width cut them off. The
                      row wraps, so a long one goes under the name on a narrow card. */}
                  {/* A pill in the tone of the level it is at: grey off, amber on trial, green sending directly, with a
                      dot of that tone before the name, so where it stands reads from across the page. */}
                  <SelectTrigger
                    id='agent-customer'
                    size='sm'
                    className={cn(
                      'w-auto max-w-full shrink-0 rounded-full border-transparent pl-3 font-medium [&_svg]:text-current [&_svg]:opacity-70',
                      LEVEL_TONE[customerAgent],
                    )}
                  >
                    <span
                      aria-hidden
                      className='size-1.5 rounded-full bg-current'
                    />
                    <SelectValue />
                  </SelectTrigger>
                  {/* As wide as its longest level, which says in brackets what the level does: at the trigger's width
                      those were cut off. It hangs from the trigger's right edge, where the card ends. */}
                  <SelectContent
                    className={SELECT_CONTENT}
                    align='end'
                    alignItemWithTrigger={false}
                  >
                    <SelectGroup>
                      {CUSTOMER_LEVELS.map((level) => (
                        <SelectItem
                          key={level}
                          value={level}
                          disabled={level === 'auto' && !mayAuto}
                        >
                          {/* The name alone in the trigger, from `items`; here with what it does under it. */}
                          <span className='flex flex-col gap-0.5 py-0.5'>
                            <span>
                              {t(`agentSettings.customerLevels.${level}`)}
                            </span>
                            {level === 'off' ? null : (
                              <span className='text-xs text-muted-foreground'>
                                {t(`agentSettings.customerLevelHints.${level}`)}
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              {/* The card's second part, as every card has it, beside what only this one has: the bar that sending by
                  itself has to meet, and where it stands against it. */}
              <div className='grid border-t sm:grid-cols-2'>
                {facts('customerAgent', t('agentSettings.customerAgentHint'))}
                <div className='border-t p-4 sm:border-t-0 sm:border-l'>
                  <FieldGroup className={twoColumnFields}>
                    {/* The name its replies sent directly go under on the timeline, the row's whole width. */}
                    {customerWorks ? (
                      <Field className='sm:col-span-2'>
                        <FieldLabel htmlFor='agent-customer-name'>
                          {t('agentSettings.customerAgentName')}
                        </FieldLabel>
                        <Input
                          id='agent-customer-name'
                          maxLength={40}
                          disabled={!editable}
                          placeholder={t(
                            'agentSettings.customerAgentNamePlaceholder',
                          )}
                          value={customerAgentName}
                          onChange={(event) =>
                            setCustomerAgentName(event.target.value)
                          }
                        />
                        <FieldDescription>
                          {t('agentSettings.customerAgentNameHint')}
                        </FieldDescription>
                      </Field>
                    ) : null}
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
                </div>
              </div>
            </div>
          </FieldGroup>
        </CardForm>
      </div>
      {leave.dialog}
    </>
  );
}

/**
 * A part of the page: its title, its settings and its Save, under a rule (the `divide-y border-t`
 * around them, so the first has one too, between it and the page's heading) with room above and below, and no card
 * around it. The things the agent does are cards already, and a card around a list of cards drew two frames around
 * every one of them.
 */
const pageSection = 'flex flex-col gap-4 py-8 last:pb-0';

/**
 * A part's title, alone: no grey line under it. What a part holds is plain from what is in it, and each thing in it
 * has its own line of help where one is needed.
 */
function SectionHeading({
  id,
  title,
}: {
  readonly id?: string;
  readonly title: string;
}): ReactElement {
  return (
    <h2 id={id} className='text-lg font-medium'>
      {title}
    </h2>
  );
}

/**
 * A part of the page that saves its own settings: named by its title, with its error under it and its Save at its
 * foot. Save waits for a change.
 */
function CardForm({
  card,
  title,
  editable,
  busy,
  changed,
  error,
  onSave,
  children,
}: {
  readonly card: Card;
  readonly title: string;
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
      className={pageSection}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <SectionHeading id={titleId} title={title} />
      {error ? <FormFailure message={error} /> : null}
      {children}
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

/** The tone of each level of replying to the customer, on its select. */
const LEVEL_TONE: Record<(typeof CUSTOMER_LEVELS)[number], string> = {
  off: 'bg-muted text-muted-foreground hover:bg-muted/80 dark:bg-muted dark:hover:bg-muted/80',
  suggest:
    'bg-(--status-warning-background) text-(--status-warning) hover:bg-(--status-warning-background)/80 dark:bg-(--status-warning-background)',
  auto: 'bg-(--status-success-background) text-(--status-success) hover:bg-(--status-success-background)/80 dark:bg-(--status-success-background)',
};

/**
 * One thing the agent does, on or off, as a card in two parts: a heading that is its name with the switch at the end
 * of the line, and under a rule everything said of it as one list of named rows (what it does, its skills, its eval
 * sets, how it is carried out, when it runs, how people answered it), so nothing about it stands apart from the rest
 * in a paragraph of its own.
 */
function SwitchField({
  id,
  label,
  capability,
  facts,
  checked,
  disabled,
  onChange,
}: {
  readonly id: string;
  readonly label: string;
  /** Whose mark stands before the name. */
  readonly capability: Capability;
  /** What it does and what it rests on: its description, skills, eval sets, how it is carried out and when it runs. */
  readonly facts: ReactNode;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactElement {
  return (
    <CapabilityCard
      capability={capability}
      heading={
        <FieldLabel htmlFor={id} className='text-base'>
          {label}
        </FieldLabel>
      }
      control={
        <Switch
          id={id}
          className='shrink-0'
          disabled={disabled}
          checked={checked}
          onCheckedChange={onChange}
        />
      }
      facts={facts}
    />
  );
}

/**
 * A capability's card: its mark and name with what turns it on or off, over what it does and rests on. The two parts
 * are two rows of the list's own grid (`grid-rows-subgrid` over two rows), so the cards of a row share the height of
 * each part.
 */
function CapabilityCard({
  capability,
  heading,
  control,
  facts,
}: {
  readonly capability: Capability;
  /** Its name: the label of its switch, or a heading for the one that has none. */
  readonly heading: ReactNode;
  /** Its switch, or what says why it has none. */
  readonly control: ReactNode;
  readonly facts: ReactNode;
}): ReactElement {
  return (
    <div className='row-span-2 grid grid-rows-subgrid gap-0 overflow-hidden rounded-lg border bg-card'>
      <div className='flex items-center justify-between gap-4 px-4 py-3'>
        <div className='flex min-w-0 items-center gap-2.5'>
          <CapabilityIcon capability={capability} />
          {heading}
        </div>
        {control}
      </div>
      {/* The list has its own room around it. A card stretched to its neighbour's height keeps the room it does not
          need at the bottom, or under its list when it has a footer, which then sits at the card's foot. */}
      <div className='flex flex-col border-t'>{facts}</div>
    </div>
  );
}

/** Where replying to the customer stands against its bar: what sending directly needs, and whether it has it. */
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
  const status = trust.met ? 'met' : savedAuto ? 'fellBack' : 'notYet';
  return (
    <div className='flex flex-col gap-2.5 rounded-lg bg-muted/50 px-3 py-2.5 text-sm'>
      <div className='flex items-center justify-between gap-3'>
        <span className='font-medium'>{t('agentSettings.trust.title')}</span>
        {/* Its standing in the tint it means: met in the primary one, fallen back in the destructive one. */}
        <StatusBadge
          tone={
            status === 'met'
              ? 'info'
              : status === 'fellBack'
                ? 'danger'
                : 'neutral'
          }
          // Not yet: on the page's ground, as the panel under it is muted already.
          className={status === 'notYet' ? 'bg-background' : undefined}
        >
          {t(`agentSettings.trust.${status}`)}
        </StatusBadge>
      </div>
      <div className='grid grid-cols-2 gap-4'>
        <TrustMeter
          label={t('agentSettings.trust.decided')}
          value={t('agentSettings.trust.decidedValue', {
            decided: trust.decided,
            sample: trust.sample,
          })}
          filled={trust.decided / trust.sample}
        />
        {/* The share sent unchanged, against a mark where the bar is. */}
        <TrustMeter
          label={t('agentSettings.trust.unchanged')}
          value={t('agentSettings.trust.unchangedValue', {
            percent,
            target: trust.unchangedPercent,
          })}
          filled={percent / 100}
          mark={trust.unchangedPercent / 100}
        />
      </div>
    </div>
  );
}

/** One figure against its bar: its name and value over a thin track. */
function TrustMeter({
  label,
  value,
  filled,
  mark,
}: {
  readonly label: string;
  readonly value: string;
  /** How much of the track it fills, 0 to 1. */
  readonly filled: number;
  /** Where the bar stands on the track, when it is not its end. */
  readonly mark?: number;
}): ReactElement {
  const width = `${Math.min(Math.max(filled, 0), 1) * 100}%`;
  return (
    <div className='flex min-w-0 flex-col gap-1.5'>
      <div className='flex items-baseline justify-between gap-2'>
        <span className='text-muted-foreground'>{label}</span>
        <span className='font-medium tabular-nums'>{value}</span>
      </div>
      <div className='relative h-1.5 rounded-full bg-border'>
        <div className='h-full rounded-full bg-primary' style={{ width }} />
        {mark === undefined ? null : (
          <div
            aria-hidden
            className='absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/60'
            style={{ left: `${mark * 100}%` }}
          />
        )}
      </div>
    </div>
  );
}
