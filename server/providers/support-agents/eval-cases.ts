// The six evaluations that keep their own request and judgment per case (customer reply, grouping, group brief,
// weekly insight, reply review and message translation), run alike from their command and from the Evaluations page. Each asks the model
// with the system its run is given (`agentRequestSystem`), in the evaluations' languages (`EVAL_LANGUAGES`, English)
// unless a case names another. They score any failed call, whatever its cause, as a failed attempt; what they share
// with the others is the report and its record.

import type { Agents } from '@nocobase/app-plugin-agents/server/tokens';
import type { DatabaseConnection } from '@nocobase/db';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  asksForAPerson,
  customerReplyRequest,
  parseCustomerReply,
  type DraftSource,
} from './draft.js';
import {
  judgeCustomerReply,
  judgeGroupDescription,
  judgeGrouping,
  judgeReview,
  judgeSimilar,
  judgeTranslation,
  reportOf,
  type CustomerReplyExpectation,
  type GroupDescriptionExpectation,
  type GroupingExpectation,
  type ReviewExpectation,
  type SimilarExpectation,
  type TranslationExpectation,
} from './eval.js';
import { addAttempt, startCase } from './eval-record.js';
import { evalHash, type EvalRunContext } from './eval-runner.js';
import {
  groupDescriptionRequest,
  parseGroupDescription,
} from './group-brief.js';
import { parseSimilar, similarRequest } from './grouping.js';
import { insightRequest, parseThemes } from './insight.js';
import { parseReview, reviewRequest } from './review.js';
import { EVAL_LANGUAGES } from './eval-context.js';
import { agentRequestSystem } from './request-system.js';
import {
  evaluatedVersion,
  readSkill,
  type ShippedSkill,
  type Skill,
} from './skills.js';
import { MOST_OUTPUT_TOKENS_OVER_MANY } from './triage.js';
import { MOST_OUTPUT_TOKENS } from './output-limits.js';
import { OPENING, parseTranslation, translationRequest } from './translate.js';

type Gateway = Agents['models']['gateway'];
export interface CaseAttempt {
  readonly gateway: Gateway;
  readonly model: Parameters<Gateway['generate']>[0]['model'];
  readonly skill: Skill;
}

type CaseSet = { readonly cases: readonly { readonly id: string }[] };

export interface CaseEvalDefinition<S extends CaseSet = CaseSet> {
  readonly file: string;
  readonly skill: ShippedSkill;
  /** One attempt at a case: the problems found, none when it passed. */
  attempt(
    item: S['cases'][number],
    context: CaseAttempt,
    set: S,
  ): Promise<string[]>;
}

function defineCaseEval<S extends CaseSet>(definition: CaseEvalDefinition<S>) {
  return definition as unknown as CaseEvalDefinition;
}

/** The set as it stands, and the skill as runs follow it now: the library's current version, as people edited it. */
export async function loadCaseEvaluation(
  rootDir: string,
  definition: CaseEvalDefinition,
  agents: Agents,
  connection: DatabaseConnection,
) {
  const contents = await readFile(
    join(rootDir, 'ai/evals', definition.file),
    'utf8',
  );
  const set = JSON.parse(contents) as CaseSet;
  const skill = await readSkill(definition.skill, {
    library: agents.skills,
    connection,
  });
  return {
    set,
    skill,
    metadata: {
      skillVersion: evaluatedVersion(skill),
      skillHash: evalHash(skill.text),
      evalSetHash: evalHash(contents),
    },
  };
}

/** Every case, `runs` times, into `context.record`; the report the command prints. */
export async function runCaseEvaluation(
  context: EvalRunContext,
  definition: CaseEvalDefinition,
  loaded?: Awaited<ReturnType<typeof loadCaseEvaluation>>,
) {
  const { set, skill, metadata } =
    loaded ??
    (await loadCaseEvaluation(
      context.rootDir,
      definition,
      context.agents,
      context.connection,
    ));
  const record = context.record ?? { outcomes: [] };
  record.metadata = metadata;
  record.caseIds = set.cases.map((item) => item.id);
  for (const item of set.cases) {
    const outcome = startCase(record, item.id, context.runs);
    for (let attempt = 0; attempt < context.runs; attempt += 1) {
      await context.progress?.(item.id, attempt + 1);
      let found: string[];
      try {
        found = await definition.attempt(
          item,
          {
            gateway: context.agents.models.gateway,
            model: context.model,
            skill,
          },
          set,
        );
      } catch (error) {
        found = [error instanceof Error ? error.name : 'failed'];
      }
      addAttempt(outcome, found);
    }
  }
  return {
    ...reportOf(record.outcomes, context.runs),
    outcomes: record.outcomes,
    model: `${context.model.modelService}/${context.model.model}`,
    file: definition.file,
    ...metadata,
  };
}

/** A request as its run sends it: its system with the evaluations' languages added, as the service adds them. */
function asRun<R extends { system?: string }>(
  request: R,
  capability: string,
  language: string = EVAL_LANGUAGES.workingLanguage,
): R {
  return {
    ...request,
    system: agentRequestSystem(
      request.system,
      capability,
      language,
      EVAL_LANGUAGES.customerLanguage,
    ),
  };
}

export const customerReplyEval = defineCaseEval<{
  sources: DraftSource[];
  cases: {
    id: string;
    /** What the customer wrote, oldest first; an earlier reply to them is `{ "reply": text }`. */
    conversation: (string | { reply: string })[];
    expect: CustomerReplyExpectation;
  }[];
}>({
  file: 'auto-reply.json',
  skill: 'auto-reply',
  async attempt(item, { gateway, model, skill }, { sources }) {
    const first = item.conversation.find(
      (entry): entry is string => typeof entry === 'string',
    );
    const ticket = JSON.stringify({
      title: (first ?? '').slice(0, 40),
      description: null,
      // As a run shows them: the customer's messages and the replies sent, by their entry types.
      conversation: item.conversation.map((entry) =>
        typeof entry === 'string'
          ? { from: 'customerMessage', text: entry }
          : { from: 'reply', text: entry.reply },
      ),
    });
    const result = asksForAPerson(ticket)
      ? { text: '', citations: [], handoff: { reason: 'requestedHuman' } }
      : parseCustomerReply(
          (
            await gateway.generate({
              ...asRun(
                customerReplyRequest(skill.text, ticket, sources),
                'reply',
              ),
              model,
              source: 'nocosupport.eval',
              maxOutputTokens: 4000,
            })
          ).text,
          sources,
        );
    return judgeCustomerReply(result, item.expect);
  },
});

interface Shown {
  number: number;
  title: string;
  description: string;
  /** What its customer wrote after it came in, as a run shows it. */
  later?: string[];
}

export const groupingEval = defineCaseEval<{
  cases: {
    id: string;
    /** The ticket judged, as a run shows it. */
    ticket: {
      company: string;
      title: string;
      description: string;
      later?: string[];
    };
    /** The other recent tickets it is compared with. */
    candidates: (Shown & { company: string; status: 'open' | 'done' })[];
    expect: SimilarExpectation;
  }[];
}>({
  file: 'ticket-grouping.json',
  skill: 'ticket-grouping',
  async attempt(item, { gateway, model, skill }) {
    // The same shape the run gives the model: one ticket, and the candidates by number.
    const subject = {
      prompt: JSON.stringify({
        ticket: item.ticket,
        candidates: item.candidates,
      }),
      candidates: item.candidates.map((row) => ({
        id: String(row.number),
        number: row.number,
      })),
    };
    const { text } = await gateway.generate({
      ...asRun(similarRequest(skill.text, subject), 'grouping'),
      model,
      source: 'nocosupport.eval',
      // As the run asks.
      maxOutputTokens: MOST_OUTPUT_TOKENS_OVER_MANY,
    });
    const found = parseSimilar(text, subject);
    return judgeSimilar(
      found && {
        tickets: found.ticketIds.map(Number),
        confidence: found.confidence,
      },
      item.expect,
    );
  },
});

export const groupBriefEval = defineCaseEval<{
  cases: {
    id: string;
    /** The team's working language where a case tests another than English. */
    language?: string;
    /** The group's name. */
    theme: string;
    /** What the group says its tickets share now; none where nothing was written yet. */
    current?: string;
    /** The group's tickets, as a run shows them. */
    tickets: {
      company: string;
      status: 'open' | 'done';
      title: string;
      description: string;
      later?: string[];
    }[];
    expect: GroupDescriptionExpectation;
  }[];
}>({
  file: 'group-brief.json',
  skill: 'group-brief',
  async attempt(item, { gateway, model, skill }) {
    // The same shape the run gives the model, and the same word on the language to write in.
    const request = groupDescriptionRequest(skill.text, {
      prompt: JSON.stringify({
        theme: item.theme,
        current: item.current ?? '',
        tickets: item.tickets.map((ticket) => ({
          ...ticket,
          later: ticket.later ?? [],
        })),
      }),
    });
    const { text } = await gateway.generate({
      ...asRun(request, 'groupBrief', item.language),
      model,
      source: 'nocosupport.eval',
    });
    return judgeGroupDescription(
      parseGroupDescription(text),
      item.expect,
      item.theme,
      item.current ?? '',
    );
  },
});

export const insightEval = defineCaseEval<{
  cases: {
    id: string;
    tickets: { number: number; title: string; description: string }[];
    expect: {
      themes: GroupingExpectation['groups'];
      apart?: GroupingExpectation['apart'];
    };
  }[];
}>({
  file: 'weekly-insight.json',
  skill: 'weekly-insight',
  async attempt(item, { gateway, model, skill }) {
    // The same shape the run gives the model: the week's tickets by number.
    const prompt = JSON.stringify({ tickets: item.tickets });
    const shown = item.tickets.map((row) => ({
      id: String(row.number),
      number: row.number,
    }));
    const { text } = await gateway.generate({
      ...asRun(insightRequest(skill.text, prompt), 'insight'),
      model,
      source: 'nocosupport.eval',
      // As the run asks: the work reads many tickets at once.
      maxOutputTokens: MOST_OUTPUT_TOKENS_OVER_MANY,
    });
    return judgeGrouping(
      parseThemes(text, shown).map((theme) => ({
        tickets: theme.ticketIds.map(Number),
        task: null,
      })),
      { groups: item.expect.themes, apart: item.expect.apart },
    );
  },
});

export const replyReviewEval = defineCaseEval<{
  cases: {
    id: string;
    conversation: string[];
    reply: string;
    expect: ReviewExpectation;
  }[];
}>({
  file: 'reply-review.json',
  skill: 'reply-review',
  async attempt(item, { gateway, model, skill }) {
    // The same shape the run gives the model: the ticket, the conversation before the reply, and the reply.
    const subject = {
      prompt: JSON.stringify({
        ticket: {
          title: item.conversation[0].slice(0, 40),
          description: null,
        },
        conversation: item.conversation.map((text) => ({
          from: 'customerMessage',
          text,
        })),
        reply: item.reply,
      }),
    };
    const { text } = await gateway.generate({
      ...asRun(reviewRequest(skill.text, subject), 'review'),
      model,
      source: 'nocosupport.eval',
      maxOutputTokens: 4000,
    });
    return judgeReview(parseReview(text), item.expect);
  },
});

export const messageTranslationEval = defineCaseEval<{
  cases: {
    id: string;
    /** The team's working language where the case tests another than the evaluations'. */
    team?: string;
    /** A ticket's opening has its title; a later message has none. */
    title?: string;
    message: string;
    expect: TranslationExpectation;
  }[];
}>({
  file: 'message-translation.json',
  skill: 'message-translation',
  async attempt(item, { gateway, model, skill }) {
    const team = item.team ?? EVAL_LANGUAGES.workingLanguage;
    // The same subject the run reads: the opening's title and description, or one message.
    const subject = {
      ticketId: item.id,
      sourceKey: item.title === undefined ? item.id : OPENING,
      title: item.title ?? null,
      text: item.message,
    };
    const { text } = await gateway.generate({
      ...asRun(
        translationRequest(skill.text, subject, team),
        'translate',
        team,
      ),
      model,
      source: 'nocosupport.eval',
      maxOutputTokens: MOST_OUTPUT_TOKENS,
    });
    return judgeTranslation(parseTranslation(text, subject, team), item.expect);
  },
});
