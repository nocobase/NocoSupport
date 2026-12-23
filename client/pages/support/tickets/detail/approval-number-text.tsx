import { documentPagePath } from '@nocobase/app-plugin-approvals/client';
import type { ReactElement } from 'react';

import { RecordLink } from '#components/record-link';

/**
 * An activity sentence whose approval number opens that approval's page in the approval center; the sentence as it
 * is when it names no approval or the number is not in it.
 */
export function ApprovalNumberText({
  text,
  reference,
}: {
  readonly text: string;
  readonly reference: { readonly id: string; readonly label: string } | null;
}): ReactElement {
  const at = reference ? text.indexOf(reference.label) : -1;
  if (!reference || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <RecordLink
        to={documentPagePath(reference.id)}
        className='font-normal text-inherit tabular-nums underline decoration-muted-foreground/40 underline-offset-4'
      >
        {reference.label}
      </RecordLink>
      {text.slice(at + reference.label.length)}
    </>
  );
}
