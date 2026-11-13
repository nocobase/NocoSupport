import type { ReactElement, ReactNode } from 'react';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { tabLinkClassName } from '#components/tab-link';
import { Card, CardContent, CardHeader, CardTitle } from '#components/ui/card';

/**
 * Application change (recorded in `.agents/rules/components.md`): an optional `presets` tab, shown first when its
 * label is given (NocoSupport's Presets overview).
 */
export type WorkflowTab = 'presets' | 'definitions' | 'executions';

/** The caller owns routes, tab URLs and permissions; details replace the list chrome. */
export interface WorkflowManagementLayoutProps {
  title: string;
  description?: ReactNode;
  labels: Record<Exclude<WorkflowTab, 'presets'>, string> & {
    readonly presets?: string;
  };
  tab: WorkflowTab;
  onTabChange: (tab: WorkflowTab) => void;
  detail?: boolean;
  children: ReactNode;
}

export function WorkflowManagementLayout({
  title,
  description,
  labels,
  tab,
  onTabChange,
  detail = false,
  children,
}: WorkflowManagementLayoutProps): ReactElement {
  return (
    <PageContainer>
      {!detail && (
        <>
          <PageHeader title={title} description={description} />
          {/* Application change: the tabs as the application's list and record pages draw their views (`tab-link.ts`),
              ghost buttons over a rule, rather than the registry's line tabs. */}
          <nav
            aria-label={title}
            className='flex flex-wrap gap-1 border-b pb-2'
          >
            {(
              [
                ...(labels.presets ? (['presets'] as const) : []),
                'definitions',
                'executions',
              ] as const
            ).map((item) => (
              <button
                key={item}
                type='button'
                aria-current={item === tab ? 'page' : undefined}
                className={tabLinkClassName()}
                onClick={() => onTabChange(item)}
              >
                {labels[item]}
              </button>
            ))}
          </nav>
        </>
      )}
      {children}
    </PageContainer>
  );
}

export interface WorkflowDefinitionDetailProps {
  diagram: ReactNode;
  parameters?: ReactNode;
  diagramTitle: string;
  parametersTitle: string;
  /**
   * Application change (recorded): `stack` renders the parameters as given, without the single titled Card, for a
   * caller that shows one Card per parameter group.
   */
  parametersLayout?: 'card' | 'stack';
}

export function WorkflowDefinitionDetail({
  diagram,
  parameters,
  diagramTitle,
  parametersTitle,
  parametersLayout = 'card',
}: WorkflowDefinitionDetailProps): ReactElement {
  return (
    <div className='flex flex-col gap-4'>
      <div
        className={
          parameters == null
            ? 'min-w-0'
            : 'grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
        }
      >
        <Card className='min-w-0' role='region' aria-label={diagramTitle}>
          <CardHeader>
            <CardTitle>
              <h2>{diagramTitle}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className='flex flex-1 flex-col'>{diagram}</CardContent>
        </Card>
        {parameters != null && parametersLayout === 'stack' ? (
          <div
            className='flex min-w-0 flex-col gap-4'
            role='region'
            aria-label={parametersTitle}
          >
            {parameters}
          </div>
        ) : null}
        {parameters != null && parametersLayout === 'card' && (
          <Card className='min-w-0' role='region' aria-label={parametersTitle}>
            <CardHeader>
              <CardTitle>
                <h2>{parametersTitle}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>{parameters}</CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
