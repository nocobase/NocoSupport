import { createHash } from 'node:crypto';

import {
  traceRead,
  traceOf,
  type AgentTrace,
} from '../../support/agent-trace.js';
import type { AppAuthorization } from '@nocobase/app-plugin-authorization/server';
import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { Knowledge } from '@nocobase/app-plugin-knowledge/server/tokens';
import {
  isUniqueConstraintViolation,
  type DatabaseConnection,
  type DatabaseManager,
} from '@nocobase/db';

import {
  answeredByAPerson,
  customerTrustOf,
  heldByItsWords,
  leaveUnfoundGroup,
  queueInsight,
  saidOf,
  standingWith,
  openGapQuestions,
  writeCustomerReplyOutcome,
  writeDraftOutcome,
  writePreparedDraftOutcome,
  writeInsightOutcome,
  writeMaybeSame,
  writeSimilarOutcome,
  writeNextSteps,
  type AgentAction,
  type AgentCapability,
  type AgentRunStatus,
  type HeldReason,
  type SuggestionStatus,
} from '../../support/agent-runs.js';
import { myTicketPath } from '../../support/paths.js';
import { wordsLanguage } from '../../support/im-auto-replies.js';
import {
  noticeSafely,
  recordNotices,
  ticketLabel,
} from '../../support/inbox.js';
import {
  agentWorking,
  readSetting,
  type AgentSettings,
} from '../../support/settings.js';
import { applyTriage } from '../../support/triage-apply.js';
import {
  writeTicketEntry,
  type ReplyMail,
} from '../../support/ticket-reply.js';
import { reachesTicket } from '../../routes/support/ticket-access.js';
import { readerAuthorization } from '../../support/reader-authorization.js';
import { appendEntry } from '../../support/tickets.js';
import { sourceUrls } from '../../support/knowledge-sources/sync.js';
import { parseJson, sortableId, toDate } from '../../support/ticket-rows.js';
import {
  asksForAPerson,
  customerReplyRequest,
  customerSubject,
  draftRequest,
  draftSubject,
  parseCustomerReply,
  type CustomerReplyResult,
  type DraftSource,
  findSources,
  parseDraft,
  parseQueries,
  queryRequest,
  withNotedGaps,
  withHelpLinks,
} from './draft.js';
import {
  EXTERNAL_SPACE,
  HELP_CENTER_READER,
  HELP_SPACE,
} from '../../support/knowledge-spaces.js';
import { SETTLED_TRIGGERS, settledFor } from './draft-settled.js';
import { solvedBefore } from './solved-before.js';
import {
  parseSimilar,
  similarRequest,
  similarSubject,
  type FoundSimilar,
} from './grouping.js';
import {
  insightRequest,
  insightSubject,
  parseThemes,
  WEEK_MS,
  type Theme,
} from './insight.js';
import {
  nextStepRequest,
  nextStepSubject,
  parseNextStep,
} from './next-step.js';
import {
  finishChecks,
  investigationItems,
  investigationMaterial,
  investigationRequest,
  parseInvestigation,
  type SourceCheck,
} from './investigation.js';
import {
  gatherGithub,
  githubSkipped,
  investigationQueryRequest,
  parseInvestigationQueries,
  type GithubMaterial,
  INVESTIGATION_ISSUE_SEARCH_FALLBACK_REQUESTS,
} from './investigation-github.js';
import {
  CallBudget,
  GithubAgentRefusal,
  INVESTIGATION_GITHUB_CALLS,
} from '../support-github/agent-reader.js';
import type { SupportGithub } from '../support-github.js';
import {
  readSkill,
  shippedVersion,
  type ShippedSkill,
  type Skill,
  type SkillLibrary,
  SkillMissing,
} from './skills.js';
import {
  acknowledgementLanguageRequest,
  acknowledgementTextRequest,
  parseAcknowledgementLanguage,
  parseAcknowledgementText,
  parseReplyTranslation,
  parseTranslation,
  repeatedTranslation,
  replyTranslationRequest,
  TITLE,
  translationRequest,
  translationSubject,
  writeTranslation,
} from './translate.js';
import {
  type GroupDescription,
  groupDescriptionRequest,
  groupSubject,
  parseGroupDescription,
} from './group-brief.js';
import {
  type GapAdvice,
  gapAdviceRequest,
  parseGapAdvice,
} from './gap-advice.js';
import { agentRequestSystem, FOR_THE_CUSTOMER } from './request-system.js';
import {
  MOST_OUTPUT_TOKENS,
  MOST_OUTPUT_TOKENS_INVESTIGATION,
  OVER_MANY_TICKETS,
} from './output-limits.js';
import {
  InvalidModelOutput,
  MOST_OUTPUT_TOKENS_OVER_MANY,
  NoModelAnswer,
  heldToChoice,
  parseTriage,
  triagePrompt,
  triageSubject,
} from './triage.js';

type Row = Record<string, unknown>;

/** Runs taken at each turn of the schedule: a burst of tickets waits rather than hitting a provider's limits at once. */
const BATCH = 5;
/** How long an investigation waits for its ticket's triage and look for the same problem before it goes without. */
export const INVESTIGATION_WAITS_MS = 2 * 60_000;
/** How much later a run that waits for another is looked at again. */
const HELD_FOR_MS = 3000;
export const MOST_ATTEMPTS = 3;
const MODEL_TIMEOUT_MS = 90_000;
/** How long an acknowledgement waits for its translation before it goes as written. */
const ACKNOWLEDGEMENT_TIMEOUT_MS = 15_000;
/**
 * How long a run taken up from the queue is held for. It is renewed while the run works (`LEASE_RENEW_MS`), so a run
 * whose process was lost, as on every restart of a development server, is taken up again within a minute rather than
 * after a run's longest time.
 */
const RUN_LEASE_MS = 60_000;
/** How often a working run renews its lease: well within `RUN_LEASE_MS`, so a slow database does not lose it. */
export const LEASE_RENEW_MS = 20_000;
/** Long enough for one attempt with the SDK's own retries; held by a run carried out in a request, never renewed. */
const LEASE_MS = 5 * 60_000;
const RETRY_AFTER_MS = [60_000, 5 * 60_000] as const;
/** A reply could not be translated, with the failure's code. */
export class ReplyTranslationFailed extends Error {
  constructor(readonly code: string) {
    super(`The reply could not be translated (${code}).`);
    this.name = 'ReplyTranslationFailed';
  }
}

/** A knowledge gap could not be advised on, with the failure's code. */
export class GapAdviceFailed extends Error {
  constructor(readonly code: string) {
    super(`The knowledge gap could not be advised on (${code}).`);
    this.name = 'GapAdviceFailed';
  }
}

const MODEL_TIMEOUT_OVER_MANY_MS = 4 * 60_000;

/** Failures of the installation rather than of a ticket, which asking again or telling each owner would not help. */
const INSTALLATION_FAILURES = new Set([
  'config',
  'auth',
  'quota',
  'skillMissing',
]);
/** Failures that end a run at once: the same request would fail the same way. */
const FINAL_FAILURES = new Set([
  ...INSTALLATION_FAILURES,
  'contextOverflow',
  'filtered',
  'noAccess',
]);

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';

function failureCodeOf(error: unknown): string {
  if (error instanceof InvalidModelOutput) return 'invalidOutput';
  if (error instanceof SkillMissing) return 'skillMissing';
  // By name and code rather than by class: the plugin's class may reach us through another copy of its module.
  const code = (error as { readonly code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'unknown';
}

/** The ticket changed while a reply was being sent; the run is tried again on the ticket as it is now. */
class TicketChanged extends Error {
  readonly code = 'ticketChanged';
}

/** The names of the tags on a ticket, which help tell whether it reports a bug. */
async function ticketTagNames(
  connection: DatabaseConnection,
  ticketId: string,
): Promise<string[]> {
  const rows = await connection.query
    .selectFrom('ticketTags')
    .innerJoin('tags', 'tags.id', 'ticketTags.tagId')
    .select('tags.name as name')
    .where('ticketTags.ticketId', '=', ticketId)
    .execute();
  return rows.map((row) => str(row.name)).filter(Boolean);
}

/** Whoever a run reads as may not see its ticket: asking again would not change that. */
class ReaderCannotSee extends Error {
  readonly code = 'noAccess';
}

/** What sending a reply needs of the mail service: recording the delivery, and sending it once committed. */
export interface AgentMail extends ReplyMail {
  submitTicket(ticketId: string): Promise<void>;
}

interface Logger {
  warn(details: Record<string, unknown>, message: string): void;
}

/**
 * Carries out queued agent runs. Each is claimed by a conditional update, so several processes can drain at once. A run
 * ends with a recorded result or a recorded reason, and only failures that may pass are tried again.
 */
export class SupportAgentService {
  constructor(
    private readonly databases: DatabaseManager,
    private readonly gateway: () => Pick<
      Agents['models']['gateway'],
      'generate'
    >,
    private readonly logger: Logger,
    private readonly knowledge: () => Knowledge,
    /** Absent where mail is not set up: a reply then goes out through the portal and the chat channels alone. */
    private readonly mail: () => AgentMail | undefined = () => undefined,
    /** The skill library, where people edit the methods; absent, each run follows the skill as shipped. */
    private readonly skills: () => SkillLibrary | undefined = () => undefined,
    /**
     * Whose grants an investigation reads under: the person who turned it on. Absent, it reads none of the company's
     * tickets or the linked tasks, and says so.
     */
    private readonly authorization: () => AppAuthorization | undefined = () =>
      undefined,
    /** The application's base path, for the links an investigation's note gives to tickets and tasks. */
    private readonly basePath: () => string = () => '',
    /** GitHub, which an investigation of a bug reads through the agents' reader; absent, it is not read. */
    private readonly github: () => SupportGithub | undefined = () => undefined,
    /**
     * The origin customers reach the application at (`app.publicOrigin`), for the links to help center articles an
     * automatic reply gives; absent, it gives none.
     */
    private readonly publicOrigin: () => string | undefined = () => undefined,
  ) {}

  /** Where the help center's articles are, for a link that opens from a mail or a chat; null without an origin. */
  private helpAddress(): string | null {
    const origin = this.publicOrigin();
    if (!origin) return null;
    try {
      return new URL(`${this.basePath().replace(/\/$/u, '')}/help/`, origin)
        .href;
    } catch {
      return null;
    }
  }

  private announcers: ((ticketId: string) => void)[] = [];

  /**
   * Called with a ticket's id when a run on it is queued by a page or ends, however it ended: runs are written outside
   * the Repository, so nothing else tells the pages that have the ticket open. Answers how to stop.
   */
  onTicketRun(announce: (ticketId: string) => void): () => void {
    this.announcers.push(announce);
    return () => {
      this.announcers = this.announcers.filter((one) => one !== announce);
    };
  }

  /** Tells the pages that have a ticket open that one of its runs was queued or ended. */
  announce(ticketId: string): void {
    for (const announce of this.announcers) announce(ticketId);
  }

  /** The version of a skill a run would follow now, to tell what an older one wrote. */
  async skillVersion(name: ShippedSkill): Promise<string> {
    return (await this.skill(name)).version;
  }

  /** The version this installation runs of a shipped skill when nobody has edited it (`shippedVersion`), else null. */
  shippedSkillVersion(name: ShippedSkill): Promise<string | null> {
    return shippedVersion(name, {
      library: this.skills(),
      connection: this.root(),
    });
  }

  /**
   * Where each skill this application shipped is in the library now, for a page to link what an agent does to its
   * method, with the name the library shows it under, so the page says the name the link opens. One deleted from the
   * library since is left out, as is every one without a library.
   */
  async skillPlaces(): Promise<
    { slug: string; skillId: string; name: string }[]
  > {
    const library = this.skills();
    if (!library) return [];
    const [rows, listed] = await Promise.all([
      this.root()
        .query.selectFrom('supportAgentSkills')
        .select(['slug', 'skillId'])
        .orderBy('slug')
        .execute(),
      library.list(),
    ]);
    const names = new Map(listed.map((item) => [item.id, item.name]));
    return rows
      .map((row) => ({ slug: str(row.slug), skillId: str(row.skillId) }))
      .filter(({ skillId }) => names.has(skillId))
      .map((place) => ({
        ...place,
        name: names.get(place.skillId) || place.slug,
      }));
  }

  /** The method a run follows: the library's current version, else what shipped. */
  private skill(name: ShippedSkill): Promise<Skill> {
    return readSkill(name, { library: this.skills(), connection: this.root() });
  }

  /** Sources with the page each external document was read from, so that a citation can link it. */
  private async linked(
    sources: readonly DraftSource[],
  ): Promise<readonly DraftSource[]> {
    const urls = await sourceUrls(
      this.root(),
      sources.map((source) => source.docId),
    );
    return sources.map((source) =>
      urls.has(source.docId)
        ? { ...source, url: urls.get(source.docId) }
        : source,
    );
  }

  private root(): DatabaseConnection {
    return this.databases.connection();
  }

  /** Asks for the week's summary when one is due; the drain then takes it up. */
  async summarize(now: Date = new Date()): Promise<boolean> {
    return queueInsight(this.root(), now, WEEK_MS);
  }

  /** Takes up what is due without waiting for the schedule, for someone looking at the page. */
  kick(): void {
    this.drain().catch((error: unknown) => {
      this.logger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        'Agent runs could not be taken up.',
      );
    });
  }

  /** How often a working run renews its lease; shorter only in tests. */
  leaseRenewMs = LEASE_RENEW_MS;

  /** Takes up what is due. Answers how many runs it took. */
  async drain(now: Date = new Date()): Promise<number> {
    const due = await this.root()
      .query.selectFrom('supportAgentRuns')
      .selectAll()
      .where((eb) =>
        eb.or([
          eb.and([
            eb('status', '=', 'queued' satisfies AgentRunStatus),
            eb('nextAttemptAt', '<=', now),
          ]),
          // Whatever was running here lost its process: nothing else will finish it.
          eb.and([
            eb('status', '=', 'running' satisfies AgentRunStatus),
            eb('leaseUntil', '<=', now),
          ]),
        ]),
      )
      .orderBy('nextAttemptAt')
      .limit(BATCH)
      .execute();
    // The time as the pass goes on: it carries its runs out one after another, each taking as long as its model
    // does, so a run is stamped, leased and timed from when it is taken up, not from when the pass began. That made
    // every run of a pass start at one moment, and the later ones seem to take as long as all before them.
    const began = Date.now();
    const clock = (): Date => new Date(now.getTime() + (Date.now() - began));
    let taken = 0;
    for (const run of due) {
      const at = clock();
      // Left for a later pass, still queued: what it follows on its ticket is not through.
      if (await this.awaitsEarlier(run, at)) {
        await this.hold(run, at);
        continue;
      }
      if (!(await this.claim(run, at))) continue;
      taken += 1;
      const renewal = setInterval(() => {
        void this.root()
          .query.updateTable('supportAgentRuns')
          .set({ leaseUntil: new Date(clock().getTime() + RUN_LEASE_MS) })
          .where('id', '=', str(run.id))
          .where('status', '=', 'running' satisfies AgentRunStatus)
          .execute()
          // A renewal missed is made up by the next; one that keeps failing lets the run be taken up again.
          .catch(() => undefined);
      }, this.leaseRenewMs);
      renewal.unref?.();
      try {
        await this.carryOut(run, at);
      } finally {
        clearInterval(renewal);
      }
      if (run.ticketId) this.announce(str(run.ticketId));
    }
    return taken;
  }

  /**
   * Whether a run should wait for what goes before it on its ticket. A look for the same problem follows the triage,
   * whose tags order what the ticket is compared with; an investigation follows both, since it gives GitHub the
   * ticket's tags and writes what the tickets reporting the same problem are linked to. Several passes take up runs at
   * once, so being queued a moment later does not put one after another: it waits while the earlier one is queued or
   * running, and goes ahead once that has ended, however it ended. An investigation waits no longer than
   * `INVESTIGATION_WAITS_MS` from when it was asked for: an earlier run that keeps failing must not keep it from the
   * ticket.
   */
  private async awaitsEarlier(run: Row, now: Date): Promise<boolean> {
    if (!run.ticketId) return false;
    const earlier: readonly AgentCapability[] | null =
      run.capability === 'grouping'
        ? ['triage']
        : run.capability === 'investigation'
          ? ['triage', 'grouping']
          : null;
    if (!earlier) return false;
    if (run.capability === 'investigation') {
      const asked = toDate(run.createdAt);
      if (asked && now.getTime() - asked.getTime() >= INVESTIGATION_WAITS_MS)
        return false;
    }
    const waited = await this.root()
      .query.selectFrom('supportAgentRuns')
      .select('id')
      .where('ticketId', '=', str(run.ticketId))
      .where('capability', 'in', [...earlier])
      .where('id', '!=', str(run.id))
      .where('status', 'in', ['queued', 'running'] satisfies AgentRunStatus[])
      .limit(1)
      .executeTakeFirst();
    return waited !== undefined;
  }

  /**
   * Puts a run that waits a little later in the queue, still queued: a pass reads the `BATCH` runs due longest, and
   * runs left where they were would fill it turn after turn while the runs they wait for stood behind them.
   */
  private async hold(run: Row, now: Date): Promise<void> {
    await this.root()
      .query.updateTable('supportAgentRuns')
      .set({ nextAttemptAt: new Date(now.getTime() + HELD_FOR_MS) })
      .where('id', '=', str(run.id))
      .where('status', '=', 'queued' satisfies AgentRunStatus)
      .execute();
  }

  private async claim(run: Row, now: Date): Promise<boolean> {
    const result = await this.root()
      .query.updateTable('supportAgentRuns')
      .set({
        status: 'running' satisfies AgentRunStatus,
        attempts: Number(run.attempts) + 1,
        leaseUntil: new Date(now.getTime() + RUN_LEASE_MS),
        startedAt: now,
      })
      .where('id', '=', str(run.id))
      .where('status', '=', str(run.status))
      .where('attempts', '=', Number(run.attempts))
      .execute();
    return result.updatedCount === 1;
  }

  private async carryOut(run: Row, now: Date): Promise<void> {
    const id = str(run.id);
    const attempts = Number(run.attempts) + 1;
    // Lost its process on every attempt: this one is not worth another.
    if (attempts > MOST_ATTEMPTS)
      return this.fail(run, 'interrupted', new Date());
    const { values, version: effectiveSettingVersion } = await readSetting(
      this.root(),
      'agent',
    );
    // Turned off, or its model's service turned off, since it was queued: no more calls are made in its name.
    if (!(await agentWorking(this.root(), values)))
      return this.finish(id, 'skipped', 'agentDisabled');
    // Merged into another since it was queued: it is worked on there, and nothing is written of this one any more.
    if (
      run.ticketId &&
      (
        await this.root()
          .query.selectFrom('tickets')
          .select('mergedIntoId')
          .where('id', '=', str(run.ticketId))
          .executeTakeFirst()
      )?.mergedIntoId
    )
      return this.finish(id, 'skipped', 'ticketMerged');
    if (!values.model) return this.fail(run, 'config', new Date());
    const { model, workingLanguage } = values;
    try {
      const trace: AgentTrace = {
        instruction: {
          settingVersion: effectiveSettingVersion,
          backgroundIncluded: Boolean(
            values.background &&
            [
              'triage',
              'summary',
              'nextStep',
              'draft',
              'investigation',
            ].includes(str(run.capability)),
          ),
        },
        steps: [],
      };
      run.trace = trace;
      const work = await this.prepare(
        run,
        model,
        workingLanguage,
        trace,
        values.background,
      );
      if (!work) return await this.finish(id, 'skipped', 'ticketGone');
      if (typeof work === 'string')
        return await this.finish(id, 'skipped', work);
      await this.root()
        .query.updateTable('supportAgentRuns')
        .set({
          trace: JSON.stringify(trace),
          modelService: model.modelService,
          model: model.model,
          skillVersion: work.skillVersion,
          sourceEntryId: work.sourceEntryId ?? null,
        })
        .where('id', '=', id)
        .execute();
      const { answered, finish } = work;
      if (answered) {
        await this.root().transaction((tx) => answered(tx));
        return;
      }
      const customer = FOR_THE_CUSTOMER.has(str(run.capability))
        ? await this.customerLanguage(str(run.ticketId))
        : null;
      const { text } = await this.gateway().generate({
        system: agentRequestSystem(
          work.system,
          str(run.capability),
          workingLanguage,
          customer,
          values.background,
        ),
        prompt: work.prompt,
        model,
        source: `nocosupport.${str(run.capability)}`,
        ...(OVER_MANY_TICKETS.has(str(run.capability))
          ? {
              maxOutputTokens: MOST_OUTPUT_TOKENS_OVER_MANY,
              signal: AbortSignal.timeout(MODEL_TIMEOUT_OVER_MANY_MS),
            }
          : {
              maxOutputTokens:
                run.capability === 'investigation'
                  ? MOST_OUTPUT_TOKENS_INVESTIGATION
                  : MOST_OUTPUT_TOKENS,
              signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
            }),
      });
      // Nothing to parse: said as such, since an answer of the wrong shape is a different fault with a different remedy.
      if (!text.trim()) throw new NoModelAnswer();
      await this.root().transaction((tx) => finish!(tx, text));
      if (run.capability === 'reply') await this.submitMail(str(run.ticketId));
    } catch (error) {
      const code = failureCodeOf(error);
      // A provider's own words may hold anything: they go to the log, and the run keeps the code.
      this.logger.warn(
        {
          runId: id,
          code,
          error: error instanceof Error ? error.message : String(error),
        },
        'An agent run failed.',
      );
      if (FINAL_FAILURES.has(code) || attempts >= MOST_ATTEMPTS)
        return this.fail(run, code, new Date());
      await this.root()
        .query.updateTable('supportAgentRuns')
        .set({
          status: 'queued' satisfies AgentRunStatus,
          nextAttemptAt: new Date(now.getTime() + RETRY_AFTER_MS[attempts - 1]),
          leaseUntil: null,
          failureCode: code,
          ...(run.trace ? { trace: JSON.stringify(run.trace) } : {}),
        })
        .where('id', '=', id)
        .execute();
    }
  }

  /** The language the ticket's customer is answered in, when it is known. */
  private async customerLanguage(ticketId: string): Promise<string | null> {
    if (!ticketId) return null;
    const row = await this.root()
      .query.selectFrom('tickets')
      .select('customerLanguage')
      .where('id', '=', ticketId)
      .executeTakeFirst();
    return str(row?.customerLanguage) || null;
  }

  /**
   * Translates what a colleague wrote to a customer into `target` while they wait, for them to check before sending: a
   * run of its own, recorded as any other on the word of whoever asked, but carried out at once rather than queued.
   * Sends nothing. A failure ends the run and is thrown with its code.
   */
  async translateReply(input: {
    readonly ticketId: string;
    readonly authorizedById: string;
    readonly text: string;
    readonly target: string;
  }): Promise<{ readonly runId: string; readonly text: string }> {
    const setting = await readSetting(this.root(), 'agent');
    const { values } = setting;
    if (!values.enabled || values.translate === 'off')
      throw new ReplyTranslationFailed('agentDisabled');
    if (!values.model) throw new ReplyTranslationFailed('config');
    const skill = await this.skill('translation');
    const now = new Date();
    const id = sortableId();
    await this.root()
      .query.insertInto('supportAgentRuns')
      .values({
        id,
        capability: 'translateReply',
        trigger: 'person',
        trace: JSON.stringify({
          instruction: {
            skill: 'translation',
            skillVersion: skill.version,
            settingVersion: setting.version,
            backgroundIncluded: false,
          },
          steps: [],
        }),
        ticketId: input.ticketId,
        status: 'running' satisfies AgentRunStatus,
        settingVersion: setting.version,
        authorizedById: input.authorizedById,
        attempts: 1,
        nextAttemptAt: now,
        startedAt: now,
        leaseUntil: new Date(now.getTime() + LEASE_MS),
        modelService: values.model.modelService,
        model: values.model.model,
        skillVersion: skill.version,
        createdAt: now,
      })
      .execute();
    try {
      const { text } = await this.gateway().generate({
        ...replyTranslationRequest(skill.text, input.text, input.target),
        model: values.model,
        source: 'nocosupport.translateReply',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const translated = parseReplyTranslation(text);
      // With the language it was put into, for its run to say so.
      await this.finish(id, 'succeeded', null, {
        text: translated,
        target: input.target,
      });
      return { runId: id, text: translated };
    } catch (error) {
      const code = failureCodeOf(error);
      this.logger.warn(
        {
          runId: id,
          code,
          error: error instanceof Error ? error.message : String(error),
        },
        'A reply could not be translated.',
      );
      await this.finish(id, 'failed', code);
      throw new ReplyTranslationFailed(code);
    }
  }

  /**
   * What the agents wrote on a ticket, translated for a colleague to read (a draft, a handover's note, a reply they
   * sent, a summary): kept by the words and the language, so that whoever asks next reads it with no model call; `again`
   * translates it once more. Translated as a reply is, while they wait. Changes nothing they wrote.
   */
  async translateText(input: {
    readonly ticketId: string;
    readonly authorizedById: string;
    readonly text: string;
    readonly target: string;
    readonly again?: boolean;
  }): Promise<{
    readonly runId: string | null;
    readonly text: string;
    readonly kept: boolean;
    /** The model gave the words back as they were: they are already in that language, and nothing is kept. */
    readonly unchanged?: boolean;
  }> {
    const textHash = createHash('sha256').update(input.text).digest('hex');
    const kept = input.again
      ? undefined
      : await this.root()
          .query.selectFrom('supportTextTranslations')
          .select(['text', 'runId'])
          .where('ticketId', '=', input.ticketId)
          .where('textHash', '=', textHash)
          .where('targetLanguage', '=', input.target)
          .executeTakeFirst();
    if (kept)
      return {
        runId: str(kept.runId) || null,
        text: str(kept.text),
        kept: true,
      };
    const translated = await this.translateReply(input);
    const same = (words: string) => words.replace(/\s+/gu, ' ').trim();
    if (same(translated.text) === same(input.text))
      return { ...translated, kept: false, unchanged: true };
    await this.root()
      .transaction(async (tx) => {
        await tx.query
          .deleteFrom('supportTextTranslations')
          .where('ticketId', '=', input.ticketId)
          .where('textHash', '=', textHash)
          .where('targetLanguage', '=', input.target)
          .execute();
        await tx.query
          .insertInto('supportTextTranslations')
          .values({
            id: sortableId(),
            ticketId: input.ticketId,
            textHash,
            targetLanguage: input.target,
            text: translated.text,
            runId: translated.runId,
            createdAt: new Date(),
          })
          .execute();
      })
      .catch((error: unknown) => {
        // Another reader kept the same words first: theirs stand, and this one has its own to read.
        if (!isUniqueConstraintViolation(error)) throw error;
      });
    return { ...translated, kept: false };
  }

  /**
   * Where a knowledge gap belongs in the knowledge base, and what to write, as far as its ticket shows
   * (`gap-advice.ts`): a run of its own on the word of whoever asked, carried out at once, as a reply's translation is.
   * It searches as them, keeps the advice on the gap and returns it. Writes nothing else. A failure ends the run and is
   * thrown with its code; a gap that is gone or already filled answers null.
   */
  async adviseGap(input: {
    readonly gapId: string;
    readonly authorizedById: string;
  }): Promise<GapAdvice | null> {
    const gap = await this.root()
      .query.selectFrom('supportKnowledgeGaps')
      .select(['id', 'ticketId', 'question', 'status'])
      .where('id', '=', input.gapId)
      .executeTakeFirst();
    if (!gap || gap.status !== 'open') return null;
    const setting = await readSetting(this.root(), 'agent');
    const { values } = setting;
    if (!values.enabled) throw new GapAdviceFailed('agentDisabled');
    if (values.gapAdvice === 'off') throw new GapAdviceFailed('switchedOff');
    if (!values.model) throw new GapAdviceFailed('config');
    const skill = await this.skill('knowledge-gap-advice');
    const now = new Date();
    const id = sortableId();
    await this.root()
      .query.insertInto('supportAgentRuns')
      .values({
        id,
        capability: 'gapAdvice',
        trigger: 'person',
        trace: JSON.stringify({
          instruction: {
            skill: 'knowledge-gap-advice',
            skillVersion: skill.version,
            settingVersion: setting.version,
            backgroundIncluded: false,
          },
          steps: [],
        }),
        ticketId: str(gap.ticketId),
        status: 'running' satisfies AgentRunStatus,
        settingVersion: setting.version,
        authorizedById: input.authorizedById,
        attempts: 1,
        nextAttemptAt: now,
        startedAt: now,
        leaseUntil: new Date(now.getTime() + LEASE_MS),
        modelService: values.model.modelService,
        model: values.model.model,
        skillVersion: skill.version,
        createdAt: now,
      })
      .execute();
    try {
      const subject = await draftSubject(
        this.root(),
        str(gap.ticketId),
        true,
        this.skills(),
      );
      // The ticket is gone: the gap is still a question, answered from the sources alone.
      const ticket = subject?.ticket ?? JSON.stringify(null);
      const question = str(gap.question);
      const looked = await this.gateway().generate({
        ...queryRequest(JSON.stringify({ question })),
        model: values.model,
        source: 'nocosupport.gapAdvice',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const sources = await this.linked(
        await findSources(
          this.knowledge(),
          { userId: input.authorizedById },
          parseQueries(looked.text),
        ),
      );
      const request = gapAdviceRequest(skill.text, question, ticket, sources);
      const { text } = await this.gateway().generate({
        system: agentRequestSystem(
          request.system,
          'gapAdvice',
          values.workingLanguage,
          null,
        ),
        prompt: request.prompt,
        model: values.model,
        source: 'nocosupport.gapAdvice',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const advice = parseGapAdvice(text, sources);
      await this.root().transaction(async (tx) => {
        await this.finish(id, 'succeeded', null, advice, tx);
        await tx.query
          .updateTable('supportKnowledgeGaps')
          .set({
            advice: JSON.stringify(advice),
            adviceRunId: id,
            advisedAt: new Date(),
          })
          .where('id', '=', input.gapId)
          .execute();
      });
      return advice;
    } catch (error) {
      const code = failureCodeOf(error);
      this.logger.warn(
        {
          runId: id,
          code,
          error: error instanceof Error ? error.message : String(error),
        },
        'A knowledge gap could not be advised on.',
      );
      await this.finish(id, 'failed', code);
      throw new GapAdviceFailed(code);
    }
  }

  /**
   * The language a new ticket's customer reads, to send its acknowledgement in the text kept for it: the one the ticket
   * knows; else the one its words are plainly in, told with no model; else the one the same contact's latest earlier
   * ticket was found in; else, while translating is on, the one found in
   * what they wrote, by a run on the word of whoever turned the agents on, carried out at once and briefly, since the
   * mail waits for it. Null, never a failure, when it cannot be
   * had in time: the acknowledgement then goes in the team's language. Nothing is translated.
   */
  async acknowledgementLanguage(ticketId: string): Promise<string | null> {
    const ticket = await this.root()
      .query.selectFrom('tickets')
      .select(['title', 'description', 'customerLanguage', 'contactId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!ticket) return null;
    const known = str(ticket.customerLanguage) || null;
    if (known) return known;
    // Told here first, with no model: by its script, or by the Latin-script words it uses.
    const local = wordsLanguage(
      `${str(ticket.title)}\n${str(ticket.description)}`,
    );
    if (local) return local;
    // Then the language the same contact's latest earlier ticket was found in: people write as they wrote.
    const contactId = str(ticket.contactId);
    if (contactId) {
      const earlier = await this.root()
        .query.selectFrom('tickets')
        .select('customerLanguage')
        .where('contactId', '=', contactId)
        .where('id', '!=', ticketId)
        .where('customerLanguage', 'is not', null)
        .where('customerLanguage', '!=', '')
        .orderBy('createdAt', 'desc')
        .limit(1)
        .executeTakeFirst();
      const language = str(earlier?.customerLanguage);
      if (language) return language;
    }
    const setting = await readSetting(this.root(), 'agent');
    const { values } = setting;
    if (!values.enabled || values.translate === 'off' || !values.model)
      return null;
    const skill = await this.skill('translation');
    const now = new Date();
    const id = sortableId();
    await this.root()
      .query.insertInto('supportAgentRuns')
      .values({
        id,
        capability: 'translateAck',
        trigger: 'ticketCreated',
        ticketId,
        status: 'running' satisfies AgentRunStatus,
        settingVersion: setting.version,
        authorizedById: setting.updatedById,
        attempts: 1,
        nextAttemptAt: now,
        startedAt: now,
        leaseUntil: new Date(now.getTime() + LEASE_MS),
        modelService: values.model.modelService,
        model: values.model.model,
        skillVersion: skill.version,
        createdAt: now,
      })
      .execute();
    try {
      const { text } = await this.gateway().generate({
        ...acknowledgementLanguageRequest(skill.text, {
          title: str(ticket.title),
          text: str(ticket.description),
        }),
        model: values.model,
        source: 'nocosupport.translateAck',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(ACKNOWLEDGEMENT_TIMEOUT_MS),
      });
      const language = parseAcknowledgementLanguage(text);
      await this.finish(id, 'succeeded', null, { language });
      return language;
    } catch (error) {
      const code = failureCodeOf(error);
      this.logger.warn(
        {
          runId: id,
          code,
          error: error instanceof Error ? error.message : String(error),
        },
        "A new ticket's language could not be found; its acknowledgement goes in the team's language.",
      );
      await this.finish(id, 'failed', code);
      return null;
    }
  }

  /**
   * An acknowledgement a person changed in one language, translated into each of `targets`, for them to check before
   * saving: at once, while they wait, each language on its own so one that fails leaves the others. Changes nothing.
   * No run is recorded, as there is no ticket to record it on. Needs the agents on and a model.
   */
  async translateAcknowledgementText(input: {
    readonly text: string;
    readonly targets: readonly string[];
  }): Promise<{
    readonly texts: Record<string, string>;
    readonly failed: readonly string[];
  }> {
    const { values } = await readSetting(this.root(), 'agent');
    if (!values.enabled) throw new ReplyTranslationFailed('agentDisabled');
    if (!values.model) throw new ReplyTranslationFailed('config');
    const model = values.model;
    const skill = await this.skill('translation');
    const results = await Promise.all(
      input.targets.map(async (target) => {
        try {
          const { text } = await this.gateway().generate({
            ...acknowledgementTextRequest(skill.text, input.text, target),
            model,
            source: 'nocosupport.translateAck',
            maxOutputTokens: MOST_OUTPUT_TOKENS,
            signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
          });
          return [target, parseAcknowledgementText(text, input.text)] as const;
        } catch (error) {
          this.logger.warn(
            {
              target,
              error: error instanceof Error ? error.message : String(error),
            },
            'An acknowledgement could not be translated.',
          );
          return [target, null] as const;
        }
      }),
    );
    return {
      texts: Object.fromEntries(
        results.flatMap(([target, text]) => (text ? [[target, text]] : [])),
      ),
      failed: results.flatMap(([target, text]) => (text ? [] : [target])),
    };
  }

  /**
   * What a capability asks the model, and what it does with the answer. Null when its ticket is gone; the reason, as the
   * run keeps it, when there is nothing left to do for another.
   */
  private async prepare(
    run: Row,
    model: { readonly modelService: string; readonly model: string },
    team: string,
    trace: AgentTrace,
    background: string,
  ): Promise<
    | {
        readonly system?: string;
        readonly prompt: string;
        readonly skillVersion: string;
        readonly sourceEntryId?: string | null;
        readonly finish?: (
          tx: DatabaseConnection,
          text: string,
        ) => Promise<void>;
        /** Settled without asking a model. */
        readonly answered?: (tx: DatabaseConnection) => Promise<void>;
      }
    | 'agentDisabled'
    | 'notNeeded'
    | null
  > {
    const skillOf = async (name: ShippedSkill) => {
      const skill = await this.skill(name);
      Object.assign(trace.instruction, {
        skill: name,
        skillVersion: skill.version,
      });
      return skill;
    };
    const readEntries = (
      entries: readonly string[],
      characters: Record<string, number> = {},
    ) =>
      traceRead(
        trace,
        'read_timeline',
        entries.map((id) => ({
          type: 'entry',
          id,
          ...(characters[id] !== undefined
            ? { readCharacters: characters[id] }
            : {}),
        })),
      );
    const observeSearch = (q: string) => {
      const step = traceRead(trace, 'search_knowledge', [], { q });
      step.status = 'running';
      return {
        completed: (hits: readonly { docId: string }[]) => {
          step.status = 'completed';
          step.refs = hits.map((hit) => ({ type: 'doc', id: hit.docId }));
        },
        failed: (code: string) => {
          step.status = 'failed';
          step.failureCode = code;
        },
      };
    };
    const id = str(run.id);
    const ticketId = str(run.ticketId);
    if (ticketId)
      traceRead(trace, 'read_ticket', [{ type: 'ticket', id: ticketId }]);
    // Carried out while someone waited: one whose process was lost is not taken up again.
    if (
      run.capability === 'translateReply' ||
      run.capability === 'translateAck' ||
      run.capability === 'gapAdvice'
    )
      return 'notNeeded';
    if (run.capability === 'translate') {
      // Into the language the colleague chose, else the team's.
      const target = str(run.targetLanguage) || team;
      const entryId = str(run.sourceEntryId) || null;
      const skill = await skillOf('translation');
      const subject = await translationSubject(this.root(), ticketId, entryId);
      if (!subject) return null;
      if ('traceEntries' in subject && Array.isArray(subject.traceEntries))
        readEntries(
          subject.traceEntries,
          'traceEntryCharacters' in subject
            ? (subject.traceEntryCharacters as Record<string, number>)
            : {},
        );
      // The title is the ticket's, which is read already; a message is an entry.
      if (entryId && entryId !== TITLE) readEntries([entryId]);
      const finish = async (
        tx: DatabaseConnection,
        result: ReturnType<typeof parseTranslation>,
      ) => {
        await this.finish(id, 'succeeded', null, result, tx);
        await writeTranslation(tx, { id }, subject, target, result, new Date());
      };
      // The description again, as a mail's ticket has it: its translation stands. Not when this message was translated
      // before: a colleague asked for it again, and gets a translation of its own.
      const before = await this.root()
        .query.selectFrom('supportTranslations')
        .select('id')
        .where('ticketId', '=', ticketId)
        .where('sourceKey', '=', subject.sourceKey)
        .where('targetLanguage', '=', target)
        .executeTakeFirst();
      const repeated = before
        ? null
        : await repeatedTranslation(this.root(), subject, target);
      if (repeated)
        return {
          prompt: '',
          skillVersion: skill.version,
          sourceEntryId: entryId,
          answered: (tx) => finish(tx, repeated),
        };
      // Nothing written: no language to find and nothing to translate.
      if (!subject.text.trim() && !subject.title?.trim())
        return {
          prompt: '',
          skillVersion: skill.version,
          sourceEntryId: entryId,
          answered: (tx) =>
            finish(tx, {
              language: null,
              requested: null,
              title: null,
              text: null,
            }),
        };
      return {
        ...translationRequest(skill.text, subject, target),
        skillVersion: skill.version,
        sourceEntryId: entryId,
        finish: (tx, text) =>
          finish(tx, parseTranslation(text, subject, target)),
      };
    }
    if (run.capability === 'nextStep') {
      const skill = await skillOf('ticket-brief');
      const subject = await nextStepSubject(this.root(), ticketId);
      if (!subject) return null;
      if ('traceEntries' in subject && Array.isArray(subject.traceEntries))
        readEntries(
          subject.traceEntries,
          'traceEntryCharacters' in subject ? subject.traceEntryCharacters : {},
        );
      return {
        ...nextStepRequest(skill.text, subject),
        skillVersion: skill.version,
        sourceEntryId: subject.sourceEntryId,
        finish: async (tx, text) => {
          const result = parseNextStep(text, { done: subject.done });
          await this.finish(id, 'succeeded', null, result, tx);
          // The next step is said in the summary now: actions an earlier run proposed and nobody decided are set
          // aside, so the page shows none of them beside it.
          await writeNextSteps(tx, { id, ticketId }, [], new Date());
        },
      };
    }
    // A summary no longer has a run of its own: the next step writes where the ticket stands in the same answer. One
    // still queued from before is not carried out.
    if (run.capability === 'summary') return 'notNeeded';
    if (run.capability === 'reply') {
      const { customerAgent: mode, customerTrust } = (
        await readSetting(this.root(), 'agent')
      ).values;
      if (mode === 'off') return 'agentDisabled';
      const skill = await skillOf('auto-reply');
      const subject = await customerSubject(this.root(), ticketId);
      if (!subject) return null;
      if ('traceEntries' in subject && Array.isArray(subject.traceEntries))
        readEntries(
          subject.traceEntries,
          'traceEntryCharacters' in subject ? subject.traceEntryCharacters : {},
        );
      const finish =
        (result: CustomerReplyResult) => async (tx: DatabaseConnection) => {
          const now = new Date();
          // One rule on trial and when sending (decided 2026-11-30): a reply it may send is a draft on trial and goes
          // out when sending; one its words keep for a person is handed over in both, with no draft. So every draft a
          // trial leaves is one sending would send, and the bar measures sending itself.
          const own = heldByItsWords(
            result,
            Boolean(result.asks) && (await this.askedBefore(tx, id, ticketId)),
          );
          const outcome: CustomerReplyResult = own
            ? {
                text: '',
                answerable: false,
                gap: result.gap,
                citations: [],
                handoff: { reason: 'noKnowledge', note: '' },
              }
            : {
                ...result,
                // The help center's articles it rests on, for the customer to read more: on trial too, so a draft a
                // person sends is what sending would have sent.
                text: withHelpLinks(
                  result.text,
                  result.citations,
                  this.helpAddress(),
                  // Read in the run's own transaction: another connection would wait on it.
                  str(
                    (
                      await tx.query
                        .selectFrom('tickets')
                        .select('customerLanguage')
                        .where('id', '=', ticketId)
                        .executeTakeFirst()
                    )?.customerLanguage,
                  ) || null,
                ),
              };
          const sending =
            mode === 'auto'
              ? await this.sendDirectly(
                  tx,
                  { id, ticketId },
                  outcome,
                  customerTrust,
                  now,
                )
              : null;
          await this.finish(
            id,
            'succeeded',
            null,
            { ...outcome, mode, ...(own ? { held: own } : {}), ...sending },
            tx,
          );
          // Anything it does not send waits for a person, as when it only suggests.
          if (!sending?.sent)
            await writeCustomerReplyOutcome(tx, { id, ticketId }, outcome, now);
        };
      if (asksForAPerson(subject.ticket))
        return {
          prompt: '',
          skillVersion: skill.version,
          sourceEntryId: subject.sourceEntryId,
          answered: finish({
            text: '',
            answerable: false,
            gap: null,
            citations: [],
            // The reason says it all, in the reader's language.
            handoff: { reason: 'requestedHuman', note: '' },
          }),
        };
      const looked = await this.gateway().generate({
        ...queryRequest(subject.ticket, { language: team }),
        model,
        source: 'nocosupport.reply',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      // What a customer is told rests only on what any customer may read: the help center's articles while it is
      // open, as anyone reads them there, and public websites' pages. Closed, its articles are not yet confirmed for
      // customers ("make sure customers may see everything" is what opening it asks), so a reply does not tell them.
      const queries = parseQueries(looked.text);
      const helpCenterOpen = Boolean(
        (await readSetting(this.root(), 'helpCenter')).values.enabled,
      );
      trace.instruction.helpCenterOpen = helpCenterOpen;
      const sources = await this.linked(
        await findSources(
          this.knowledge(),
          HELP_CENTER_READER,
          queries,
          helpCenterOpen ? [HELP_SPACE, EXTERNAL_SPACE] : [EXTERNAL_SPACE],
          observeSearch,
        ),
      );
      return {
        ...customerReplyRequest(
          skill.text,
          // What it already noted as missing, so the same question is noted once (`noteGap`).
          withNotedGaps(
            subject.ticket,
            await openGapQuestions(this.root(), ticketId),
          ),
          sources,
        ),
        skillVersion: skill.version,
        sourceEntryId: subject.sourceEntryId,
        finish: (tx, text) => finish(parseCustomerReply(text, sources))(tx),
      };
    }
    if (run.capability === 'insight') {
      const skill = await skillOf('weekly-insight');
      const subject = await insightSubject(this.root(), new Date());
      const finish =
        (themes: readonly Theme[]) => async (tx: DatabaseConnection) => {
          const insight = { ...subject, themes };
          await writeInsightOutcome(tx, id, insight, new Date());
          await this.finish(
            id,
            'succeeded',
            null,
            {
              tickets: subject.tickets,
              themes: themes.map((theme) => ({
                theme: theme.theme,
                tickets: theme.ticketIds.length,
              })),
              spikes: subject.spikes.length,
            },
            tx,
          );
        };
      // Too few tickets to have themes: the counts stand alone.
      if (!subject.prompt)
        return {
          prompt: '',
          skillVersion: skill.version,
          answered: finish([]),
        };
      const { prompt } = subject;
      return {
        ...insightRequest(skill.text, prompt),
        skillVersion: skill.version,
        finish: (tx, text) => finish(parseThemes(text, subject.shown))(tx),
      };
    }
    if (run.capability === 'groupBrief') {
      // What a group's tickets share, written again after the group gained or lost one. The group is the run's
      // `sourceEntryId`; gone, or down to one ticket, there is nothing to say and it settles without a call.
      const groupId = str(run.sourceEntryId);
      const skill = await skillOf('group-brief');
      const subject = groupId ? await groupSubject(this.root(), groupId) : null;
      const finish =
        (answer: GroupDescription | null) => async (tx: DatabaseConnection) => {
          // What the group says is kept where the model found it still fits (null, or the same words given back),
          // which needs something there to keep: a group nobody described yet is not described by keeping.
          const kept = Boolean(
            subject?.current &&
            answer &&
            (answer.description === null ||
              answer.description === subject.current),
          );
          const description = kept ? '' : (answer?.description ?? '');
          // A name is replaced only by another: the same one given back is the model keeping it. Never with an
          // answer that names nothing in common.
          const theme =
            subject && (kept || description) && answer?.theme !== subject.theme
              ? (answer?.theme ?? null)
              : null;
          // An answer that names nothing in common leaves what the group said before: an honest blank from the
          // model is no reason to take a description away.
          if (subject && (description || theme))
            await tx.query
              .updateTable('supportAgentGroups')
              .set({
                ...(description ? { reason: description } : {}),
                ...(theme ? { theme } : {}),
              })
              .where('id', '=', groupId)
              .execute();
          await this.finish(
            id,
            'succeeded',
            null,
            {
              groupId,
              tickets: subject?.ticketIds.length ?? 0,
              written: Boolean(subject && description),
              // Read again and found to say what the tickets share still: nothing to write.
              ...(kept ? { kept: true } : {}),
              // What it wrote, for the list of runs to show as any run's words.
              ...(subject && description ? { text: description } : {}),
              // The name it gave the group, where the one it had no longer named what the tickets share.
              ...(theme ? { theme, themeBefore: subject?.theme } : {}),
            },
            tx,
          );
        };
      if (!subject)
        return {
          prompt: '',
          skillVersion: skill.version,
          answered: finish(null),
        };
      traceRead(
        trace,
        'read_recent_tickets',
        subject.ticketIds.map((ticket) => ({ type: 'ticket', id: ticket })),
      );
      trace.instruction.inputs = { ticketIds: [...subject.ticketIds] };
      return {
        ...groupDescriptionRequest(skill.text, subject),
        skillVersion: skill.version,
        sourceEntryId: groupId,
        finish: (tx, text) => finish(parseGroupDescription(text))(tx),
      };
    }
    if (run.capability === 'grouping') {
      // A run over every open ticket at once, queued before each ticket looked for its own: not carried out.
      if (!ticketId) return 'notNeeded';
      const skill = await skillOf('ticket-grouping');
      const subject = await similarSubject(this.root(), ticketId, new Date());
      const finish =
        (answer: FoundSimilar | null) => async (tx: DatabaseConnection) => {
          // Never against a person's word: a ticket someone said does not report the same problem as this one is
          // not found to again, sure or not.
          const { apart } = await saidOf(tx, ticketId);
          const named = answer?.ticketIds.filter((one) => !apart.has(one));
          const found =
            answer && named?.length ? { ...answer, ticketIds: named } : null;
          // Only what it is sure of is a group. What it is not sure of is a lead on this ticket alone, for a
          // person to say whether it is the same problem, and is kept here, with the run.
          const sure = found?.confidence === 'certain' ? found : null;
          const doubted = found && !sure ? found : null;
          // A look a person asked for says what it found now: where it read tickets of the group this one stands
          // in and is sure of none, the ticket leaves that group first, free to join whatever it did find. A look
          // made by itself when a ticket comes in takes nothing out.
          const left =
            run.trigger === 'person' && subject
              ? await leaveUnfoundGroup(
                  tx,
                  ticketId,
                  subject.candidates.map((one) => one.id),
                  sure?.ticketIds ?? [],
                )
              : false;
          const written = sure
            ? await writeSimilarOutcome(tx, id, ticketId, sure, new Date())
            : null;
          // Every look says anew what it doubts: with none, what an earlier look left unanswered goes.
          await writeMaybeSame(
            tx,
            id,
            ticketId,
            doubted?.ticketIds ?? [],
            doubted?.reason ?? '',
            new Date(),
          );
          const numberOf = new Map(
            subject?.candidates.map((one) => [one.id, one.number]),
          );
          await this.finish(
            id,
            'succeeded',
            null,
            {
              theme: sure?.theme ?? null,
              // How many other tickets it found to report the same problem, and how many tickets joined the group.
              tickets: sure?.ticketIds.length ?? 0,
              added: written?.added ?? 0,
              // Which of them stand with this ticket now, whichever look put each there: what its process tells as
              // its conclusion, since a look that joins a group places only its own ticket.
              found: sure
                ? await standingWith(tx, ticketId, sure.ticketIds)
                : [],
              // It no longer found the group the ticket stood in, and took the ticket out of it.
              ...(left ? { left: true } : {}),
              ...(doubted
                ? {
                    unsure: {
                      tickets: doubted.ticketIds.flatMap((one) => {
                        const number = numberOf.get(one);
                        return number === undefined ? [] : [number];
                      }),
                      reason: doubted.reason,
                      // What the problem would be called, for the group a person makes by saying it is the same.
                      theme: doubted.theme,
                    },
                  }
                : {}),
            },
            tx,
          );
        };
      // Gone, merged into another, or with nothing recent to compare it with: settled without asking a model.
      if (!subject)
        return {
          prompt: '',
          skillVersion: skill.version,
          answered: finish(null),
        };
      traceRead(
        trace,
        'read_recent_tickets',
        subject.candidates.map((ticket) => ({ type: 'ticket', id: ticket.id })),
      );
      trace.instruction.inputs = {
        ticketIds: subject.candidates.map((ticket) => ticket.id),
      };
      return {
        ...similarRequest(skill.text, subject),
        skillVersion: skill.version,
        finish: (tx, text) => finish(parseSimilar(text, subject))(tx),
      };
    }
    if (run.capability === 'investigation') {
      const skill = await skillOf('ticket-investigation');
      const authorizedById = str(run.authorizedById);
      const authorization = this.authorization();
      // Everything it reads, it reads as whoever turned it on: their grants, with what their teams bring, and their
      // knowledge base. That starts with this ticket: one they cannot see, or no longer may, is not read at all.
      const authz =
        authorizedById && authorization
          ? await readerAuthorization(authorization, authorizedById)
          : null;
      if (
        !authz ||
        !(await reachesTicket(this.databases, authz, 'view', ticketId))
      ) {
        const exists = await this.root()
          .query.selectFrom('tickets')
          .select('id')
          .where('id', '=', ticketId)
          .executeTakeFirst();
        if (!exists) return null;
        throw new ReaderCannotSee();
      }
      const subject = await draftSubject(
        this.root(),
        ticketId,
        true,
        this.skills(),
      );
      if (!subject) return null;
      readEntries(subject.traceEntries, subject.traceEntryCharacters);
      let material = await investigationMaterial(
        this.root(),
        ticketId,
        authz,
        new Date(),
      );
      if (material.companyTickets.length)
        traceRead(
          trace,
          'read_company_tickets',
          material.companyTickets.map((ticket) => ({
            type: 'ticket',
            id: ticket.id,
          })),
        );
      if (material.sameProblem?.length)
        traceRead(
          trace,
          'read_same_problem',
          material.sameProblem.flatMap((group) => [
            ...group.tickets.map((ticket) => ({
              type: 'ticket' as const,
              id: ticket.id,
            })),
            ...group.tasks.map((task) => ({
              type: 'task' as const,
              id: task.id,
            })),
          ]),
        );
      if (material.tasks.length)
        traceRead(
          trace,
          'read_tasks',
          material.tasks.map((task) => ({ type: 'task', id: task.id })),
        );
      // With repositories the agents may read, the first call also says whether this is a bug and what to ask GitHub;
      // without, it is asked as before.
      const github = this.github();
      const reader = github?.agentReader();
      const repos = reader ? await reader.repos() : [];
      const tags = await ticketTagNames(this.root(), ticketId);
      // What the ticket stands at now, which says how urgent it is and what it is about; how it got there is not read.
      const now = await this.root()
        .query.selectFrom('tickets')
        .select(['priority'])
        .where('id', '=', ticketId)
        .executeTakeFirst();
      const investigated = JSON.stringify({
        ...(JSON.parse(subject.ticket) as Record<string, unknown>),
        priority: str(now?.priority) || null,
        tags,
      });
      const looked = await this.gateway().generate({
        ...(repos.length
          ? investigationQueryRequest(subject.ticket, tags, background, team)
          : queryRequest(subject.ticket, { background, language: team })),
        model,
        source: 'nocosupport.investigation',
        maxOutputTokens: MOST_OUTPUT_TOKENS_INVESTIGATION,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const asked = repos.length
        ? parseInvestigationQueries(looked.text)
        : { queries: parseQueries(looked.text), github: null };
      const { queries } = asked;
      // A search that fails is a source not checked, shown on its process page, not a failed investigation.
      let searchFailed = false;
      const sources = await this.linked(
        await findSources(
          this.knowledge(),
          { userId: authorizedById },
          queries,
          undefined,
          observeSearch,
        ).catch(() => {
          searchFailed = true;
          return [];
        }),
      );
      // GitHub only for a bug, as the same person, within the run's limit (`investigation-github.ts`).
      let githubMaterial: GithubMaterial | null = null;
      let githubChecks: readonly SourceCheck[] = githubSkipped('noAgentRepos');
      if (github && reader && repos.length && asked.github) {
        if (!asked.github.bug) githubChecks = githubSkipped('notBug');
        else
          try {
            const session = await reader.open(
              authz,
              ticketId,
              new CallBudget(
                INVESTIGATION_GITHUB_CALLS,
                INVESTIGATION_ISSUE_SEARCH_FALLBACK_REQUESTS,
              ),
            );
            githubMaterial = await gatherGithub(
              session,
              asked.github,
              str((JSON.parse(subject.ticket) as { title?: unknown }).title),
              github.webUrl,
              (step) => {
                const read = traceRead(
                  trace,
                  step.tool,
                  [],
                  step.q ? { q: step.q } : undefined,
                );
                if (step.resultCount !== undefined)
                  read.resultCount = step.resultCount;
                if (step.failureCode) {
                  read.status = 'failed';
                  read.failureCode = step.failureCode;
                }
              },
            );
            githubChecks = githubMaterial.checks;
          } catch (error) {
            githubChecks = githubSkipped(
              error instanceof GithubAgentRefusal &&
                error.code === 'GITHUB_NOT_CONNECTED'
                ? 'noAgentRepos'
                : 'noAccess',
            );
          }
      }
      const checks = finishChecks(
        material.checks,
        { failed: searchFailed, found: sources.length },
        githubChecks,
      );
      material = { ...material, github: githubMaterial };
      const items = investigationItems(material, sources, this.basePath());
      return {
        ...investigationRequest(
          skill.text,
          investigated,
          material,
          sources,
          checks,
        ),
        skillVersion: skill.version,
        sourceEntryId: subject.sourceEntryId,
        finish: async (tx, text) => {
          const result = parseInvestigation(text, items, checks, team);
          // The note is the agent's, on the run's record; writing it starts nothing else.
          const entry = await appendEntry(tx, {
            ticketId,
            at: new Date(),
            type: 'note',
            actorType: 'agent',
            actorId: null,
            content: result.note,
            customerVisible: false,
            agentRunId: id,
          });
          await this.finish(
            id,
            'succeeded',
            null,
            { ...result, noteEntryId: str(entry.id) },
            tx,
          );
        },
      };
    }
    if (run.capability === 'draft') {
      const skill = await skillOf('reply-draft');
      const subject = await draftSubject(
        this.root(),
        ticketId,
        true,
        this.skills(),
      );
      if (!subject) return null;
      if ('traceEntries' in subject && Array.isArray(subject.traceEntries))
        readEntries(
          subject.traceEntries,
          'traceEntryCharacters' in subject ? subject.traceEntryCharacters : {},
        );
      // Written on what was settled for the ticket, a task done or an approval decided, rather than asked for: that
      // is read with the ticket, and a ticket with neither any more has nothing to be told.
      const prepared = SETTLED_TRIGGERS.includes(run.trigger as never);
      const occasion = prepared
        ? await settledFor(this.root(), ticketId)
        : null;
      if (prepared && !occasion) return 'notNeeded';
      const looked = await this.gateway().generate({
        ...queryRequest(subject.ticket, {
          background,
          settled: occasion?.settled,
          language: team,
        }),
        model,
        source: 'nocosupport.draft',
        maxOutputTokens: MOST_OUTPUT_TOKENS,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const queries = parseQueries(looked.text);
      const sources = await this.linked(
        await findSources(
          this.knowledge(),
          { userId: str(run.authorizedById) },
          queries,
          undefined,
          observeSearch,
        ),
      );
      // How tickets reporting the same problem were answered once done, read as whoever asked: a draft on what was
      // settled for this ticket tells its customer about that, and is not shown them.
      const authorization = this.authorization();
      const solved =
        occasion || !run.authorizedById || !authorization
          ? []
          : await solvedBefore(
              this.root(),
              ticketId,
              await readerAuthorization(authorization, str(run.authorizedById)),
            );
      if (solved.length)
        traceRead(
          trace,
          'read_solved_tickets',
          solved.map((one) => ({ type: 'ticket' as const, id: one.id })),
        );
      const solvedRefs = solved.map(({ id: ticket, number }) => ({
        id: ticket,
        number,
      }));
      return {
        ...draftRequest(
          skill.text,
          withNotedGaps(
            subject.ticket,
            await openGapQuestions(this.root(), ticketId),
          ),
          sources,
          undefined,
          occasion?.settled,
          solved,
        ),
        skillVersion: skill.version,
        sourceEntryId: subject.sourceEntryId,
        finish: async (tx, text) => {
          const parsed = parseDraft(text, sources);
          if (occasion) {
            // What was settled is what the reply rests on, so it is answered whether or not an article is cited, and
            // nothing missing from the knowledge base is recorded for it. With nothing to tell the customer there is
            // no draft: the run says so (`ready`), and nothing waits in the reply box.
            const ready = parsed.text.length > 0;
            const result = {
              ...parsed,
              answerable: ready,
              gap: null,
              ready,
              ...occasion.ref,
              ...(subject.investigation
                ? {
                    basis: {
                      investigationRunId: subject.investigation.runId,
                      at: subject.investigation.at,
                    },
                  }
                : {}),
            };
            await this.finish(id, 'succeeded', null, result, tx);
            await writePreparedDraftOutcome(
              tx,
              { id, ticketId },
              result,
              new Date(),
            );
            return;
          }
          const result = {
            ...parsed,
            ...(subject.investigation
              ? {
                  basis: {
                    investigationRunId: subject.investigation.runId,
                    at: subject.investigation.at,
                  },
                }
              : {}),
            ...(solvedRefs.length ? { solvedBefore: solvedRefs } : {}),
          };
          await this.finish(id, 'succeeded', null, result, tx);
          // Prepared when the customer wrote on a ticket a person has taken up, rather than asked for: it waits in
          // the reply box for whoever handles the ticket, in place of one prepared on an earlier message.
          if (run.trigger === 'customerMessage') {
            await writePreparedDraftOutcome(
              tx,
              { id, ticketId },
              { ...result, ready: result.text.length > 0 },
              new Date(),
            );
            return;
          }
          await writeDraftOutcome(tx, { id, ticketId }, result, new Date());
        },
      };
    }
    if (run.capability === 'triage') {
      const skill = await skillOf('ticket-triage');
      const subject = await triageSubject(this.root(), ticketId);
      if (!subject) return null;
      readEntries(subject.traceEntries, subject.traceEntryCharacters);
      return {
        ...triagePrompt(skill.text, subject.tags, subject.ticket),
        sourceEntryId: subject.sourceEntryId,
        skillVersion: skill.version,
        finish: async (tx, text) => {
          const result = heldToChoice(
            parseTriage(
              text,
              subject.tags.map((tag) => str(tag.id)),
            ),
            subject.ticket,
          );
          // Carried out by the agent itself: the timeline's entries are its record, not a triage line.
          const applied = await applyTriage(
            tx,
            { id, ticketId, sourceEntryId: subject.sourceEntryId },
            result,
            new Date(),
          );
          await this.finish(id, 'succeeded', null, { ...result, applied }, tx);
        },
      };
    }
    // A capability this version does not know.
    return 'notNeeded';
  }

  /**
   * Sends a reply itself when everything allows it: it rests on the help center, the figures meet the bar, and no person
   * has answered this customer yet, since a conversation a person has taken up is theirs. Through the same entry a
   * person's reply writes, marked as an agent's. Null when there is nothing to send.
   */
  /** Whether the customer agent already asked the customer for something on this ticket, sent or drafted: it asks once. */
  private async askedBefore(
    tx: DatabaseConnection,
    runId: string,
    ticketId: string,
  ): Promise<boolean> {
    const runs = await tx.query
      .selectFrom('supportAgentRuns')
      .select('result')
      .where('ticketId', '=', ticketId)
      .where('capability', '=', 'reply')
      .where('status', '=', 'succeeded')
      .where('id', '!=', runId)
      .execute();
    return runs.some((run) => agentRunResult(run.result)?.asks === true);
  }

  private async sendDirectly(
    tx: DatabaseConnection,
    run: { readonly id: string; readonly ticketId: string },
    result: CustomerReplyResult,
    bar: AgentSettings['customerTrust'],
    now: Date,
  ): Promise<{ sent: true } | { sent: false; held: HeldReason } | null> {
    if (result.handoff || !result.text) return null;
    const held = (reason: HeldReason) => ({
      sent: false as const,
      held: reason,
    });
    // What its words would keep for a person was handed over before this (`heldByItsWords`): what is left is held only
    // by the bar and by a person's reply.
    if (!(await customerTrustOf(tx, bar)).met) return held('trust');
    // In their own words: one sent from its draft leaves the conversation the customer agent's, as on trial.
    if (await answeredByAPerson(tx, run.ticketId)) return held('personReplied');
    const ticket = await tx
      .repository('tickets')
      .findOne({ filter: { id: run.ticketId } });
    if (!ticket || ticket.mergedIntoId) return null;
    const entry = await writeTicketEntry(
      tx,
      ticket,
      {
        type: 'reply',
        actorType: 'agent',
        actorId: null,
        // Its words alone, with no note that the agent wrote them: decided for now (2026-11-29). The portal and the
        // staff timeline say so; email and chat do not.
        content: result.text.trim(),
        agentRunId: run.id,
      },
      this.mail(),
      now,
    );
    if (!entry)
      throw new TicketChanged('The ticket changed while a reply was sent.');
    await tx.query
      .insertInto('supportAgentSuggestions')
      .values({
        id: sortableId(),
        runId: run.id,
        ticketId: run.ticketId,
        action: 'customerReply' satisfies AgentAction,
        value: run.id,
        reason: '',
        status: 'sent' satisfies SuggestionStatus,
        createdAt: now,
        decidedAt: now,
      })
      .execute();
    return { sent: true };
  }

  /** Sends the mail a reply recorded, once it has committed. A failure stays with the delivery, which says so. */
  private async submitMail(ticketId: string): Promise<void> {
    try {
      await this.mail()?.submitTicket(ticketId);
    } catch (error) {
      this.logger.warn(
        {
          ticketId,
          error: error instanceof Error ? error.message : String(error),
        },
        'An agent reply’s mail could not be submitted.',
      );
    }
  }

  private async finish(
    id: string,
    status: AgentRunStatus,
    failureCode: string | null,
    result?: unknown,
    connection: DatabaseConnection = this.root(),
    trace?: AgentTrace | null,
  ): Promise<void> {
    await connection.query
      .updateTable('supportAgentRuns')
      .set({
        status,
        failureCode,
        result: result === undefined ? null : JSON.stringify(result),
        leaseUntil: null,
        finishedAt: new Date(),
        ...(trace ? { trace: JSON.stringify(trace) } : {}),
      })
      .where('id', '=', id)
      .execute();
  }

  /** Ends a run as failed and says so to whoever can act on it, in one transaction: a failure is never only a row. */
  private async fail(run: Row, code: string, at: Date): Promise<void> {
    await this.root().transaction(async (tx) => {
      await this.finish(
        str(run.id),
        'failed',
        code,
        undefined,
        tx,
        traceOf(run.trace),
      );
      await this.tell(tx, run, code, at);
    });
  }

  /**
   * A failure of the installation goes to whoever turned the agents on, once a day for each cause, since every ticket
   * would otherwise repeat it. Any other goes to the ticket's owner, or to that person while it has none.
   */
  private async tell(
    connection: DatabaseConnection,
    run: Row,
    code: string,
    at: Date,
  ): Promise<void> {
    const ticketId = str(run.ticketId);
    // A run over many tickets has no owner to tell; the next one tries again, and Runs shows it.
    if (!ticketId) return;
    const ticket = await connection.query
      .selectFrom('tickets')
      .select(['number', 'title', 'ownerId'])
      .where('id', '=', ticketId)
      .executeTakeFirst();
    if (!ticket) return;
    const installation = INSTALLATION_FAILURES.has(code);
    // Whoever asked for a summary or a draft is looking at the ticket, which says so in its place.
    if (!installation && run.capability !== 'triage') return;
    const authorizer = str(run.authorizedById);
    const userId = installation
      ? authorizer
      : str(ticket.ownerId) || authorizer;
    if (!userId) {
      this.logger.warn(
        { runId: run.id, code },
        'Nobody to tell of a failed agent run.',
      );
      return;
    }
    const label = ticketLabel(ticket.number);
    const title = str(ticket.title);
    await noticeSafely(connection, 'agentRunFailed', (savepoint) =>
      recordNotices(savepoint, [
        {
          key: installation
            ? `agentRunFailed:${code}:${at.toISOString().slice(0, 10)}:${userId}`
            : `agentRunFailed:${str(run.id)}`,
          userId,
          type: 'agentRunFailed',
          subject: { type: 'ticket', id: ticketId, label },
          data: {
            ticket: { id: ticketId, number: Number(ticket.number), title },
            failure: installation ? 'installation' : 'ticket',
          },
          // An installation's fault is the capability's to look into: its runs, on its own page of Agent settings.
          targetPath: installation
            ? `/agent-settings/results/${RUNS_PAGE[str(run.capability) as AgentCapability] ?? 'triage'}`
            : myTicketPath(ticketId),
          params: { label, title },
        },
      ]),
    );
  }
}

/**
 * The page of Agent settings a run's capability lists its runs on, by the card that capability is part of: a group's
 * description is the look for the same problem's, translating a reply or an acknowledgement the translation's.
 */
const RUNS_PAGE: Record<AgentCapability, string> = {
  triage: 'triage',
  grouping: 'similar',
  groupBrief: 'similar',
  investigation: 'investigation',
  nextStep: 'nextStep',
  summary: 'nextStep',
  draft: 'draft',
  // A card of its own: the gaps are a draft's and the automatic reply's alike.
  gapAdvice: 'gapAdvice',
  translate: 'translate',
  translateReply: 'translate',
  translateAck: 'translate',
  reply: 'customerAgent',
  insight: 'insights',
};

/** A run's stored result, as written by `finish`. */
export function agentRunResult(value: unknown): Row | null {
  return parseJson<Row>(value) ?? null;
}
