import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { LongText } from '#components/long-text';

import { EmptyValue } from '../../empty-value.js';

import { ApprovalStatusBadge } from '../../badges.js';
import { useApprovalFormat } from '../format.js';
import {
  soleApprover,
  type ApprovalDetail,
  isApplicantState,
} from '../types.js';

// The parts of an approval's page that the inbox's decision pane shows too (inbox design §5.2), so both read alike.

export function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section
      aria-label={title}
      className='flex flex-col gap-2 rounded-lg border bg-card p-4'
    >
      <h2 className='text-sm font-semibold'>{title}</h2>
      {children}
    </section>
  );
}

/** Approver with how it was chosen (design §3.3). */
export function ApproverValue({
  approval,
}: {
  readonly approval: ApprovalDetail;
}): ReactElement {
  const { t } = useTranslation();
  // A draft's, or one withdrawn: the rules are asked again when it is submitted.
  const draft = isApplicantState(approval.status);
  let name: string | undefined = approval.approver?.name;
  let hint: string | undefined;
  if (draft && approval.approverSource !== 'manual') {
    // A draft's approver from the setting is settled again at submission: show whom the setting gives now.
    const suggested = soleApprover(approval.approverChoices);
    name = suggested?.name;
    hint = suggested
      ? t('approvals.approverHint.rematch')
      : t('approvals.approverHint.none');
  } else if (approval.approverSource === 'manual')
    hint = t('approvals.approverHint.manual');
  else if (approval.approverSource === 'rule')
    hint = t('approvals.approverHint.rule');
  return (
    <span className='flex flex-col gap-0.5'>
      <span>{name ?? <EmptyValue />}</span>
      {hint ? (
        <span className='text-xs text-muted-foreground'>{hint}</span>
      ) : null}
    </span>
  );
}

/** Decision (design §3.3): waiting, decided with the comment, or withdrawn; nothing for a draft. */
export function Result({
  approval,
}: {
  readonly approval: ApprovalDetail;
}): ReactElement | null {
  const { t } = useTranslation();
  const format = useApprovalFormat();
  if (approval.status === 'draft') return null;
  let content: ReactElement;
  if (approval.status === 'pending')
    content = (
      <p className='text-sm'>
        {approval.approver
          ? t('approvals.detail.waiting', { name: approval.approver.name })
          : t('approvals.detail.waitingNoApprover')}
      </p>
    );
  else if (approval.status === 'withdrawn')
    content = (
      <p className='text-sm'>
        {t('approvals.detail.withdrawnLine', {
          name: approval.applicant?.name ?? t('approvals.detail.someone'),
          time: format.dateTime(approval.statusChangedAt),
        })}
      </p>
    );
  else
    content = (
      <div className='flex flex-col gap-2 text-sm'>
        <span className='flex flex-wrap items-center gap-2'>
          <ApprovalStatusBadge status={approval.status} size='sm' />
          <span>
            {t('approvals.detail.decidedLine', {
              name: approval.approver?.name ?? t('approvals.detail.someone'),
              time: format.dateTime(
                approval.decidedAt ?? approval.statusChangedAt,
              ),
            })}
          </span>
        </span>
        {approval.decisionComment ? (
          <LongText lines={5}>
            <p className='whitespace-pre-wrap break-words'>
              {approval.decisionComment}
            </p>
          </LongText>
        ) : null}
      </div>
    );
  return <Section title={t('approvals.detail.result')}>{content}</Section>;
}

/** History: the lifecycle's history, oldest first, from the draft's creation on (design §3.3). */
export function History({
  approval,
}: {
  readonly approval: ApprovalDetail;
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
  return (
    <Section title={t('approvals.detail.history')}>
      <ol className='flex flex-col gap-3'>
        {approval.history.map((entry) => (
          <li
            key={`${entry.transition}-${entry.at}`}
            className='flex flex-col gap-1 text-sm'
          >
            <span className='flex flex-wrap items-baseline justify-between gap-x-2'>
              <span>{sentence(entry)}</span>
              <time
                dateTime={entry.at}
                title={format.fullDateTime(entry.at)}
                className='text-xs text-muted-foreground'
              >
                {format.dateTime(entry.at)}
              </time>
            </span>
            {entry.comment ? (
              <span className='whitespace-pre-wrap break-words text-muted-foreground'>
                {t('approvals.history.comment', { comment: entry.comment })}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </Section>
  );
}
