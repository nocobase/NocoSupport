import { Trans } from 'react-i18next';
import { useTranslation } from '@nocobase/i18n/client';
import { cn } from 'cn';
import { ShieldCheck } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { useClientApplication } from '@nocobase/app-client';
import { appEdition as edition } from '#lib/edition';
import { useShellConfig, type ProductEdition } from '#lib/shell-config';
import type { SidebarFooterText } from '../../config/shell.js';
import { Badge } from '#components/ui/badge';
import { SidebarFooter, useSidebar } from '#components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '#components/tooltip';
import { Hint } from '#components/hint';

const EDITION_BADGE_LABELS: Readonly<Record<ProductEdition, string>> = {
  ce: 'CE',
  pro: 'Pro',
  ee: 'EE',
};

const EDITION_BADGE_CLASSES: Readonly<Record<ProductEdition, string>> = {
  ce: 'border-sidebar-border bg-muted/60 text-muted-foreground',
  pro: 'border-primary/30 text-primary',
  ee: 'border-primary/25 bg-primary/10 text-primary',
};

const editionLabel = edition ? EDITION_BADGE_LABELS[edition] : undefined;

/**
 * The application's sidebar footer, as `client.layout.sidebarFooter` sets it: the brand, product edition badge
 * (`CE` / `Pro` / `EE`) and version across two compact lines (`default`), a single line with the brand and
 * edition badge (`compact`), the application's own title and subtitle in Professional and Enterprise, or nothing (`false`). Every page, settings
 * included, renders the same footer so moving between areas never shifts the sidebar. In icon mode only the shield
 * remains, and a tooltip carries the full brand, slogan and version.
 *
 * Application change (`.agents/rules/shell.md`): the version is this application's own, not the template's.
 */
export function AppSidebarFooter(): ReactElement | null {
  const { t } = useTranslation();
  const { sidebarFooter } = useShellConfig();
  // Published by the server from the application's package.json.
  const publicConfig = useClientApplication().config.public;
  if (sidebarFooter === false) return null;
  const shortVersion = `v${publicConfig.get('app.version', '0.0.0')}`;
  const versionLabel = `${publicConfig.get('app.displayName', 'Default Template')} ${shortVersion}`;
  if (typeof sidebarFooter === 'object')
    return <CustomFooter text={sidebarFooter} />;
  // The tooltip and the icon's accessible name have no link, so the brand's markup is dropped there.
  const brandPartnership = t('shell.brandPartnership', {
    defaultValue: 'AI + <brand>NocoBase</brand>',
  }).replace(/<\/?brand>/g, '');
  const brandWithEdition = editionLabel
    ? `${brandPartnership} · ${editionLabel}`
    : brandPartnership;
  const buildReliableSystems = t('shell.buildReliableSystems', {
    defaultValue: 'Build with AI. Build on NocoBase.',
  });
  const partnership = (
    <Trans
      t={t}
      i18nKey='shell.brandPartnership'
      defaults='AI + <brand>NocoBase</brand>'
      components={{ brand: brandLink }}
    >
      AI + {brandLink}
    </Trans>
  );

  if (sidebarFooter === 'compact')
    return (
      <FooterFrame
        compact
        label={`${brandWithEdition} ${versionLabel}`}
        tooltip={
          <>
            <span className='font-medium'>{brandWithEdition}</span>
            <span className='opacity-70'>{versionLabel}</span>
          </>
        }
      >
        <div className='flex min-w-0 flex-1 items-center justify-between gap-2 group-data-[collapsible=icon]:hidden'>
          <p className='truncate font-medium text-sidebar-foreground'>
            {partnership}
          </p>
          {edition ? (
            <EditionBadge edition={edition} title={versionLabel} />
          ) : (
            <Hint
              text={versionLabel}
              render={
                <p className='shrink-0 text-muted-foreground tabular-nums' />
              }
            >
              {shortVersion}
            </Hint>
          )}
        </div>
      </FooterFrame>
    );

  return (
    <FooterFrame
      label={`${brandWithEdition} ${buildReliableSystems} ${versionLabel}`}
      tooltip={
        <>
          <span className='font-medium'>{brandWithEdition}</span>
          <span>{buildReliableSystems}</span>
          <span className='mt-1 opacity-70'>{versionLabel}</span>
        </>
      }
    >
      <div className='min-w-0 flex-1 group-data-[collapsible=icon]:hidden'>
        <div className='flex min-w-0 items-center justify-between gap-2'>
          <p className='truncate font-medium text-sidebar-foreground'>
            {partnership}
          </p>
          {edition ? <EditionBadge edition={edition} /> : null}
        </div>
        <Hint
          text={versionLabel}
          render={
            <p className='mt-0.5 truncate leading-4 text-muted-foreground tabular-nums' />
          }
        >
          {shortVersion}
        </Hint>
      </div>
    </FooterFrame>
  );
}

function EditionBadge({
  edition,
  title,
}: {
  readonly edition: ProductEdition;
  readonly title?: string;
}): ReactElement {
  return (
    <Badge
      variant='outline'
      data-edition={edition}
      title={title}
      className={cn(
        'shrink-0 font-semibold tracking-wide',
        EDITION_BADGE_CLASSES[edition],
      )}
    >
      {EDITION_BADGE_LABELS[edition]}
    </Badge>
  );
}

const FOOTER_LINK =
  'rounded-sm text-sidebar-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-sidebar-ring';

const brandLink = (
  <a
    className={FOOTER_LINK}
    href='https://www.nocobase.com'
    rel='noopener noreferrer'
    target='_blank'
  >
    NocoBase
  </a>
);

/** The application's own footer text: no NocoBase wording or link, the title linking only where it says so. */
function CustomFooter({
  text,
}: {
  readonly text: SidebarFooterText;
}): ReactElement {
  const { title, subtitle, href } = text;
  return (
    <FooterFrame
      compact={!subtitle}
      label={subtitle ? `${title} ${subtitle}` : title}
      tooltip={
        <>
          <span className='font-medium'>{title}</span>
          {subtitle ? <span className='opacity-70'>{subtitle}</span> : null}
        </>
      }
    >
      <div className='min-w-0 flex-1 group-data-[collapsible=icon]:hidden'>
        <p className='truncate font-medium text-sidebar-foreground'>
          {href ? (
            <a
              className={FOOTER_LINK}
              href={href}
              rel='noopener noreferrer'
              target='_blank'
            >
              {title}
            </a>
          ) : (
            title
          )}
        </p>
        {subtitle ? (
          <Hint
            text={subtitle}
            render={<p className='truncate text-muted-foreground' />}
          >
            {subtitle}
          </Hint>
        ) : null}
      </div>
    </FooterFrame>
  );
}

/** The footer's frame: the shield, which carries the text as a tooltip and accessible name in icon mode, then the text. */
function FooterFrame({
  children,
  compact = false,
  label,
  tooltip,
}: {
  readonly children: ReactNode;
  readonly compact?: boolean;
  readonly label: string;
  readonly tooltip: ReactNode;
}): ReactElement {
  const { isMobile, state } = useSidebar();
  const iconOnly = state === 'collapsed' && !isMobile;
  return (
    <SidebarFooter
      className='shrink-0 border-t border-sidebar-border'
      data-footer={compact ? 'compact' : 'default'}
    >
      {/* The menu button's horizontal inset (`px-2`, `gap-2`), so the shield lines up with the menu icons above without doubling `SidebarFooter`'s vertical padding. */}
      <div
        className={`flex min-w-0 gap-2 px-2 text-xs leading-5 ${compact ? 'items-center' : 'items-start'}`}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <span
                aria-label={iconOnly ? label : undefined}
                className='flex h-5 shrink-0 items-center rounded-sm text-sidebar-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring'
                role={iconOnly ? 'img' : undefined}
                tabIndex={iconOnly ? 0 : undefined}
              />
            }
          >
            <ShieldCheck aria-hidden className='size-4' />
          </TooltipTrigger>
          <TooltipContent
            className='max-w-56 flex-col items-start gap-0.5'
            hidden={!iconOnly}
            side='right'
          >
            {tooltip}
          </TooltipContent>
        </Tooltip>
        {children}
      </div>
    </SidebarFooter>
  );
}
