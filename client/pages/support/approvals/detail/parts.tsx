import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { LongText } from '#components/long-text';
import { Markdown } from '#components/message-markdown';

import { EmptyValue } from '../../empty-value.js';

import { approvalStatusKey } from '../../approval-states.js';
import { ApprovalStatusMark } from '../../badges.js';
import { useApprovalFormat } from '../format.js';
import type { ApprovalDetail, ApprovalHistoryEntry } from '../types.js';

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

/** Who decides it while it runs (any one of them), or who acted on it; with their avatars. */
export function ApproversValue({
  approval,
}: {
  readonly approval: ApprovalDetail;
}): ReactElement {
  if (approval.approvers.length === 0) return <EmptyValue />;
  return (
    <span className='flex min-w-0 flex-col gap-1'>
      {approval.approvers.map((person) => (
        <PersonValue key={person.id} person={person} />
      ))}
    </span>
  );
}

/** What says how an approval stands: neither its draft's creation nor a comment. */
const isStep = (entry: ApprovalHistoryEntry): boolean =>
  entry.action !== 'create' && entry.action !== 'comment';

/** Decision: waiting, decided or returned with the comment, withdrawn, canceled or ended; nothing for a draft. */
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
  const last = approval.history.findLast(isStep);
  const actor = last?.actor ?? null;
  const at = last?.at ?? approval.statusChangedAt;
  let content: ReactElement;
  // Whoever it waits on, or who decided or withdrew it, with their avatar first, as a task's comments name their writer.
  if (approval.status === 'running')
    content = (
      <p className='text-sm'>
        {approval.approvers.length ? (
          <WithPeople
            people={approval.approvers}
            sentence={(name) => t('approvals.detail.waiting', { name })}
          />
        ) : (
          t('approvals.detail.waitingNoApprover')
        )}
      </p>
    );
  else if (approval.withdrawnToRevise || approval.status === 'withdrawn') {
    const time = format.dateTime(at);
    const line = approval.withdrawnToRevise
      ? 'approvals.detail.withdrawnLine'
      : 'approvals.detail.canceledLine';
    content = (
      <p className='text-sm'>
        {actor ? (
          <WithPeople
            people={[actor]}
            sentence={(name) => t(line, { name, time })}
          />
        ) : (
          t(line, {
            name: t('approvals.detail.someone'),
            time,
          })
        )}
      </p>
    );
  } else
    content = (
      <div className='flex flex-col gap-1 text-sm'>
        <span className='flex flex-wrap items-center gap-2'>
          {actor ? <Avatar person={actor} /> : null}
          <span className='font-medium'>
            {actor?.name ?? t('approvals.detail.someone')}
          </span>
          {/* Its status as the side column shows it: the mark, then the word. */}
          <span className='inline-flex items-center gap-1.5'>
            <ApprovalStatusMark
              status={approvalStatusKey(approval)}
              decorative
            />
            {t(`approvals.status.${approvalStatusKey(approval)}`)}
          </span>
          <Hint
            text={format.fullDateTime(at)}
            render={
              <time dateTime={at} className='text-xs text-muted-foreground' />
            }
          >
            {format.dateTime(at)}
          </Hint>
        </span>
        {last?.comment ? (
          // Under the name, as a comment's text sits under its writer.
          <div className='pl-8'>
            <LongText lines={5}>
              <p className='whitespace-pre-wrap break-words'>{last.comment}</p>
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

/** The sentence of each step; one the plugin adds later reads as its status change alone. */
const STEP_SENTENCES: Readonly<Record<string, string>> = {
  create: 'create',
  submit: 'submitNoApprover',
  resubmit: 'resubmit',
  approve: 'approve',
  auto_approve: 'approve',
  reject: 'reject',
  return: 'return',
  withdraw: 'withdraw',
  cancel: 'cancel',
  terminate: 'terminate',
};
/** The steps whose comment the result above shows while they are the latest. */
const DECISIONS = new Set(['approve', 'reject', 'return', 'terminate']);

/** History: the draft's creation, then every step and comment, oldest first. */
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
  const last = approval.history.findLast(isStep);
  const amount = (value: unknown): string =>
    typeof value === 'string' || typeof value === 'number'
      ? format.amount(value)
      : '—';
  const itemName = (value: unknown): string =>
    format.itemName(typeof value === 'string' ? value : null);
  // What the applicant changed before submitting it again, each item as it read then.
  const changeSentence = (
    actor: string,
    { field, from, to }: ApprovalHistoryEntry['changes'][number],
  ): string | null => {
    switch (field) {
      case 'item':
        return t('approvals.history.itemChanged', {
          actor,
          from: itemName(from),
          to: itemName(to),
        });
      case 'amount':
        return t('approvals.history.amountChanged', {
          actor,
          from: amount(from),
          to: amount(to),
        });
      case 'description':
        return t('approvals.history.descriptionChanged', { actor });
      case 'attachments':
        return t('approvals.history.filesChanged', { actor });
      default:
        return null;
    }
  };
  const entryItems = (entry: ApprovalHistoryEntry): ReactNode => {
    if (entry.action === 'comment')
      return (
        <li key={entry.id}>
          <CommentArticle
            author={entry.actor}
            at={entry.at}
            content={entry.comment ?? ''}
          />
        </li>
      );
    const actor = entry.actor?.name ?? t('approvals.detail.someone');
    const sentence = STEP_SENTENCES[entry.action];
    if (!sentence) return null;
    // The latest decision's comment is the result's, shown above: not said twice.
    const shownAsResult =
      resultShown && entry === last && DECISIONS.has(entry.action);
    return [
      ...entry.changes.map((change) => {
        const text = changeSentence(actor, change);
        return text ? (
          <ActivityLine
            key={`${entry.id}-${change.field}`}
            text={text}
            at={entry.at}
          />
        ) : null;
      }),
      <ActivityLine
        key={entry.id}
        text={t(`approvals.history.${sentence}`, { actor })}
        at={entry.at}
      />,
      entry.comment && !shownAsResult ? (
        <li key={`${entry.id}-comment`}>
          {/* A decision's reason is the approver's words. */}
          <CommentArticle
            author={entry.actor}
            at={entry.at}
            content={entry.comment}
            plain
          />
        </li>
      ) : null,
    ];
  };
  return (
    <Section title={t('approvals.detail.history')} framed={framed}>
      {/* As a task's activity reads: one small, muted line each, its dot in the avatars' column joined to the next by a
          line, its time running on after the words. A decision's comment follows as the approver's words. */}
      <ol className='flex flex-col gap-3 [&>[data-activity]+[data-activity]]:-mt-1.5 [&>[data-activity]+[data-activity]_[data-activity-rail]]:-top-1.5 [&>[data-activity]:has(+[data-activity])_[data-activity-rail]]:bottom-0'>
        {approval.history.map(entryItems)}
      </ol>
    </Section>
  );
}

// Stands for the people in a translated sentence, to be put back as their avatars and names where the language placed them.
const PERSON_SLOT = '\u2063';

/** A sentence naming people, their avatars just before their names wherever the words put them ("等待 [沈嘉怡] 审批"). */
function WithPeople({
  people,
  sentence,
}: {
  readonly people: readonly Named[];
  readonly sentence: (name: string) => string;
}): ReactElement {
  const { locale } = useLocale();
  const [before = '', after = ''] = sentence(PERSON_SLOT).split(PERSON_SLOT);
  // "A, B or C" in the reader's language, any of whom may act; each name is found again by its place in the list.
  const parts = new Intl.ListFormat(locale, {
    type: 'disjunction',
  }).formatToParts(people.map((_, index) => String(index)));
  return (
    <>
      {before}
      {parts.map((part, index) => {
        // Chinese and Japanese write the "or" with no space of its own, which would stick to the next avatar.
        if (part.type === 'literal')
          return (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- A list formatted once: its words have no other identity.
              key={`literal-${index}`}
              className={/\s/u.test(part.value) ? undefined : 'mx-1'}
            >
              {part.value}
            </span>
          );
        const person = people[Number(part.value)];
        if (!person) return null;
        return (
          <span
            key={person.id}
            className='inline-flex items-center gap-1.5 align-bottom font-medium'
          >
            <InitialAvatar
              id={person.id}
              name={person.name}
              size='sm'
              className='shrink-0 data-[size=sm]:size-5'
            />
            {person.name}
          </span>
        );
      })}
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
  readonly author: Named | null;
  readonly at: string;
  readonly content: string;
  readonly plain?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  const name = author?.name ?? t('approvals.detail.someone');
  return (
    <article className='flex min-w-0 flex-col gap-1'>
      <header className='flex min-w-0 items-center gap-2 text-sm'>
        <InitialAvatar
          id={author?.id ?? name}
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
