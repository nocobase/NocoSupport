import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { LongText } from '#components/long-text';
import { Markdown } from '#components/message-markdown';

import { EmptyValue } from '../../empty-value.js';

import { ApprovalStatusMark } from '../../badges.js';
import { useApprovalFormat } from '../format.js';
import {
  soleApprover,
  type ApprovalActivity,
  type ApprovalDetail,
  type ApprovalItemRef,
  isApplicantState,
} from '../types.js';

import { InitialAvatar } from '../../initial-avatar.js';
import { RelativeTime } from '../../relative-time.js';
import type { Named } from '../../types.js';
import { Hint } from '#components/hint';

// The parts of an approval's page that the inbox's decision pane shows too (inbox design §5.2), so both read alike.

export function Section({
  title,
  framed = true,
  children,
}: {
  readonly title: string;
  /** In a card, as the inbox's pane shows it; unframed, a heading over its content, as a task's page reads. */
  readonly framed?: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className={
        framed
          ? 'flex flex-col gap-2 rounded-lg border bg-card p-4'
          : 'flex flex-col gap-2'
      }
    >
      <h2 className='text-sm font-semibold'>{title}</h2>
      {children}
    </section>
  );
}

/** A person on the approval, with their avatar, as a task's owner shows. */
export function PersonValue({
  person,
}: {
  readonly person: Named | null | undefined;
}): ReactElement {
  if (!person) return <EmptyValue />;
  return (
    <span className='inline-flex min-w-0 items-center gap-2'>
      <InitialAvatar
        id={person.id}
        name={person.name}
        size='sm'
        className='data-[size=sm]:size-5'
      />
      <span className='truncate'>{person.name}</span>
    </span>
  );
}

/**
 * The approver, with their avatar. A draft's (or one withdrawn) from the setting is settled again at submission, so it
 * shows whom the setting gives now. How the approver was chosen goes unsaid: whoever is offered may decide.
 */
export function ApproverValue({
  approval,
}: {
  readonly approval: ApprovalDetail;
}): ReactElement {
  const fromSetting =
    isApplicantState(approval.status) && approval.approverSource !== 'manual';
  return (
    <PersonValue
      person={
        fromSetting ? soleApprover(approval.approverChoices) : approval.approver
      }
    />
  );
}

/** Decision (design §3.3): waiting, decided with the comment, or withdrawn; nothing for a draft. */
export function Result({
  approval,
  framed,
}: {
  readonly approval: ApprovalDetail;
  readonly framed?: boolean;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  if (approval.status === 'draft') return null;
  let content: ReactElement;
  // Whoever it waits on, or who decided or withdrew it, with their avatar first, as a task's comments name their writer.
  if (approval.status === 'pending')
    content = (
      <p className='text-sm'>
        {approval.approver ? (
          <WithPerson
            person={approval.approver}
            sentence={(name) => t('approvals.detail.waiting', { name })}
          />
        ) : (
          t('approvals.detail.waitingNoApprover')
        )}
      </p>
    );
  else if (approval.status === 'withdrawn')
    content = (
      <p className='text-sm'>
        {approval.applicant ? (
          <WithPerson
            person={approval.applicant}
            sentence={(name) =>
              t('approvals.detail.withdrawnLine', {
                name,
                time: format.dateTime(approval.statusChangedAt),
              })
            }
          />
        ) : (
          t('approvals.detail.withdrawnLine', {
            name: t('approvals.detail.someone'),
            time: format.dateTime(approval.statusChangedAt),
          })
        )}
      </p>
    );
  else
    content = (
      <div className='flex flex-col gap-1 text-sm'>
        <span className='flex flex-wrap items-center gap-2'>
          {approval.approver ? <Avatar person={approval.approver} /> : null}
          <span className='font-medium'>
            {approval.approver?.name ?? t('approvals.detail.someone')}
          </span>
          {/* Its status as the side column shows it: the mark, then the word. */}
          <span className='inline-flex items-center gap-1.5'>
            <ApprovalStatusMark status={approval.status} decorative />
            {t(`approvals.status.${approval.status}`)}
          </span>
          <Hint
            text={format.fullDateTime(
              approval.decidedAt ?? approval.statusChangedAt,
            )}
            render={
              <time
                dateTime={approval.decidedAt ?? approval.statusChangedAt}
                className='text-xs text-muted-foreground'
              />
            }
          >
            {format.dateTime(approval.decidedAt ?? approval.statusChangedAt)}
          </Hint>
        </span>
        {approval.decisionComment ? (
          // Under the name, as a comment's text sits under its writer.
          <div className='pl-8'>
            <LongText lines={5}>
              <p className='whitespace-pre-wrap break-words'>
                {approval.decisionComment}
              </p>
            </LongText>
          </div>
        ) : null}
      </div>
    );
  return (
    <Section title={t('approvals.detail.result')} framed={framed}>
      {content}
    </Section>
  );
}

/** History: the lifecycle's history, oldest first, from the draft's creation on (design §3.3). */
export function History({
  approval,
  framed,
  resultShown = false,
}: {
  readonly approval: ApprovalDetail;
  readonly framed?: boolean;
  /** The result is shown beside it, with the latest decision's comment, which it then leaves out. */
  readonly resultShown?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const sentence = (entry: ApprovalDetail['history'][number]): string => {
    const actor = entry.actor.name ?? t('approvals.detail.someone');
    switch (entry.transition) {
      case 'submit':
        return entry.approver
          ? t('approvals.history.submit', {
              actor,
              approver: entry.approver.name,
            })
          : t('approvals.history.submitNoApprover', { actor });
      case 'approve':
      case 'reject':
      case 'withdraw':
        return t(`approvals.history.${entry.transition}`, { actor });
      default:
        return t('approvals.history.create', { actor });
    }
  };
  // A transition as a line, then the comment it was decided with unless the result above already shows it.
  const eventItems = (
    entry: ApprovalDetail['history'][number],
    index: number,
  ): ReactNode => {
    const key = `${entry.transition}-${entry.at}`;
    const line = (
      <ActivityLine key={key} text={sentence(entry)} at={entry.at} />
    );
    // The latest decision's comment is the result's, shown above: not said twice.
    const shownAsResult =
      resultShown &&
      index === approval.history.length - 1 &&
      (entry.transition === 'approve' || entry.transition === 'reject');
    if (!entry.comment || shownAsResult) return [line];
    return [
      line,
      <li key={`${key}-comment`}>
        {/* A decision's reason is the approver's words. */}
        <CommentArticle
          author={entry.actor}
          at={entry.at}
          content={entry.comment}
          plain
        />
      </li>,
    ];
  };
  // What the applicant changed before submitting, each item or person as it read then.
  const editSentence = (activity: ApprovalActivity): string => {
    const actor = activity.actor.name ?? t('approvals.detail.someone');
    if (activity.action === 'ticketChanged') {
      const ticket = (value: unknown) => {
        const named = value as { number?: number } | null;
        return named?.number === undefined
          ? t('approvals.detail.someone')
          : format.ticketNumber(named.number);
      };
      return t('approvals.history.ticketChanged', {
        actor,
        from: ticket(activity.from),
        to: ticket(activity.to),
      });
    }
    if (activity.action === 'itemChanged')
      return t('approvals.history.itemChanged', {
        actor,
        from: format.itemName(activity.from as ApprovalItemRef | null),
        to: format.itemName(activity.to as ApprovalItemRef | null),
      });
    if (activity.action === 'approverChanged') {
      const from = (activity.from as Named | null)?.name;
      const to = (activity.to as Named | null)?.name;
      if (!to) return t('approvals.history.approverCleared', { actor });
      if (!from) return t('approvals.history.approverSet', { actor, to });
      return t('approvals.history.approverChanged', { actor, from, to });
    }
    return t('approvals.history.descriptionChanged', { actor });
  };
  // Transitions, edits and comments in the order they happened; a comment made at the same moment follows.
  const timeline = [
    ...approval.history.map((entry, index) => ({
      kind: 'event' as const,
      at: entry.at,
      entry,
      index,
    })),
    ...(approval.activities ?? []).map((activity) => ({
      kind: 'edit' as const,
      at: activity.at,
      activity,
    })),
    ...(approval.comments ?? []).map((comment) => ({
      kind: 'comment' as const,
      at: comment.at,
      comment,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <Section title={t('approvals.detail.history')} framed={framed}>
      {/* As a task's activity reads: one small, muted line each, its dot in the avatars' column joined to the next by a
          line, its time running on after the words. A decision's comment follows as the approver's words. */}
      <ol className='flex flex-col gap-3 [&>[data-activity]+[data-activity]]:-mt-1.5 [&>[data-activity]+[data-activity]_[data-activity-rail]]:-top-1.5 [&>[data-activity]:has(+[data-activity])_[data-activity-rail]]:bottom-0'>
        {timeline.map((item) =>
          item.kind === 'edit' ? (
            <ActivityLine
              key={`edit-${item.activity.id}`}
              text={editSentence(item.activity)}
              at={item.at}
            />
          ) : item.kind === 'comment' ? (
            <li key={`comment-${item.comment.id}`}>
              <CommentArticle
                author={item.comment.author}
                at={item.comment.at}
                content={item.comment.content}
              />
            </li>
          ) : (
            eventItems(item.entry, item.index)
          ),
        )}
      </ol>
    </Section>
  );
}

// Stands for the person in a translated sentence, to be put back as their avatar and name where the language placed them.
const PERSON_SLOT = '\u2063';

/** A sentence naming someone, their avatar just before their name wherever the words put it ("等待 [沈嘉怡] 审批"). */
function WithPerson({
  person,
  sentence,
}: {
  readonly person: Named;
  readonly sentence: (name: string) => string;
}): ReactElement {
  const [before = '', after = ''] = sentence(PERSON_SLOT).split(PERSON_SLOT);
  return (
    <>
      {before}
      <span className='inline-flex items-center gap-1.5 align-bottom font-medium'>
        <InitialAvatar
          id={person.id}
          name={person.name}
          size='sm'
          className='shrink-0 data-[size=sm]:size-5'
        />
        {person.name}
      </span>
      {after}
    </>
  );
}

/** One thing that happened, as a task's activity reads: a muted line, its dot on the rail joining it to the next. */
function ActivityLine({
  text,
  at,
}: {
  readonly text: string;
  readonly at: string;
}): ReactElement {
  const format = useApprovalFormat();
  return (
    <li data-activity=''>
      <div className='flex items-start gap-2 text-xs text-muted-foreground'>
        <span className='relative w-6 shrink-0 self-stretch' aria-hidden='true'>
          <span
            data-activity-rail=''
            className='absolute inset-x-0 top-[0.5lh] bottom-[calc(100%-0.5lh)] mx-auto w-px bg-muted-foreground/30'
          />
          <span className='relative flex h-[1lh] items-center justify-center'>
            {/* The background hides the line just around the dot. */}
            <span className='rounded-full bg-background p-1'>
              <span className='block size-1.5 rounded-full bg-muted-foreground/60' />
            </span>
          </span>
        </span>
        <p className='min-w-0 flex-1 break-words'>
          {text}
          <RelativeTime
            at={at}
            full={format.fullDateTime(at)}
            className='ml-2.5 whitespace-nowrap'
          />
        </p>
      </div>
    </li>
  );
}

/** A person's avatar beside their name in a sentence. */
function Avatar({ person }: { readonly person: Named }): ReactElement {
  return (
    <InitialAvatar
      id={person.id}
      name={person.name}
      size='sm'
      className='shrink-0 data-[size=sm]:size-6'
    />
  );
}

/**
 * Words someone wrote on the approval, as a task's comment shows them: the writer's avatar, name and time on a line, the
 * text under it in line with the name, folded past five lines. `plain` keeps a decision's reason as typed.
 */
function CommentArticle({
  author,
  at,
  content,
  plain = false,
}: {
  readonly author: { readonly id: string | null; readonly name: string | null };
  readonly at: string;
  readonly content: string;
  readonly plain?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const name = author.name ?? t('approvals.detail.someone');
  return (
    <article className='flex min-w-0 flex-col gap-1'>
      <header className='flex min-w-0 items-center gap-2 text-sm'>
        <InitialAvatar
          id={author.id ?? name}
          name={name}
          size='sm'
          className='data-[size=sm]:size-6'
        />
        <span className='min-w-0 truncate font-medium'>{name}</span>
        <RelativeTime
          at={at}
          full={format.fullDateTime(at)}
          className='shrink-0 text-xs text-muted-foreground'
        />
      </header>
      <div className='min-w-0 pl-8 text-sm'>
        <LongText lines={5}>
          {plain ? (
            <p className='whitespace-pre-wrap break-words'>{content}</p>
          ) : (
            <Markdown>{content}</Markdown>
          )}
        </LongText>
      </div>
    </article>
  );
}
