import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { type ReactElement, useEffect } from 'react';
import { useLocation } from 'react-router';

import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Skeleton } from '#components/ui/skeleton';
import { useListData } from '#hooks/use-list-data';

import { LoadError } from '../load-error.js';
import { TicketRulesCard } from './parameter-card.js';
import {
  GROUP_ORDER,
  GROUP_SPECS,
  type ParameterGroup,
  parameterFieldId,
  parameterHeadingId,
} from './parameter-specs.js';

interface TicketWorkflow {
  readonly parameterGroups: readonly ParameterGroup[];
  readonly can: { readonly update: boolean };
}

/** Puts the focus on a group's days, or on its heading when they cannot be changed; focusing scrolls to it. */
function focusGroup(key: (typeof GROUP_ORDER)[number]): void {
  const field = GROUP_SPECS[key].fields.at(-1);
  const input = field
    ? document.getElementById(parameterFieldId(key, field.key))
    : null;
  if (input instanceof HTMLInputElement && !input.disabled) input.focus();
  else document.getElementById(parameterHeadingId(key))?.focus();
}

/**
 * Route `/settings/ticket-rules`: when a ticket waiting for the customer closes and how long one that ended can be
 * reopened, edited in place; the address's hash leads to one of them. It was Workflow management, with every workflow's
 * diagram and executions (.agents/rules/workflows.md).
 */
export default function TicketRulesPage(): ReactElement {
  const { t } = useTranslation();
  const update = useCan({
    resource: { type: 'resource', id: 'support.workflows' },
    action: 'update',
  });
  const { hash } = useLocation();
  const request = useListData<{ data: TicketWorkflow }>('workflows/tickets');
  const workflow = request.data?.data;
  const canUpdate = Boolean(workflow?.can.update && update.can);
  const [waiting, reopening] = GROUP_ORDER.map((key) =>
    workflow?.parameterGroups.find((item) => item.key === key),
  );
  const loaded = Boolean(waiting && reopening);
  useEffect(() => {
    const key = GROUP_ORDER.find(
      (item) => GROUP_SPECS[item].anchor === hash.slice(1),
    );
    if (loaded && key) focusGroup(key);
  }, [loaded, hash]);

  return (
    <PageContainer>
      <PageHeader
        title={t('workflows.title')}
        description={t('workflows.description')}
      />
      {waiting && reopening ? (
        <TicketRulesCard
          waiting={waiting}
          reopening={reopening}
          canUpdate={canUpdate}
          onSaved={request.reload}
        />
      ) : request.error ? (
        <LoadError error={request.error} onRetry={request.reload} />
      ) : (
        <div role='status' aria-label={t('status.loading')}>
          <Skeleton className='h-96 w-full' />
        </div>
      )}
    </PageContainer>
  );
}
