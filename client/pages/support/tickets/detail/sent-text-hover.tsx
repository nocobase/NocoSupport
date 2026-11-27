import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#components/ui/popover';

/**
 * A line saying the customer was sent something automatically, such as an acknowledgement by mail or in a chat, and
 * under the pointer what it said, as it went. Without the text, the line alone.
 *
 * A popover that also opens on hover rather than a hover card: a hover card never opens on a touch screen, where a
 * tap on the line opens it instead.
 */
export function SentTextHover({
  text,
  children,
}: {
  /** What was sent, in the language it went in; null when it is not known. */
  readonly text: string | null | undefined;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  if (!text?.trim()) return <>{children}</>;
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={100}
        // Dotted underneath, as a word with more to it: under the pointer, what was sent.
        nativeButton={false}
        render={
          <span className='cursor-default underline decoration-dotted decoration-from-font underline-offset-4' />
        }
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        side='bottom'
        align='start'
        sideOffset={6}
        className='flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2 p-4'
      >
        <span className='text-xs text-muted-foreground'>
          {t('tickets.sentText')}
        </span>
        {/* At the line height a message in the conversation has: it is one, said to the customer. */}
        <p className='max-h-72 overflow-y-auto text-sm break-words whitespace-pre-line'>
          {text.trim()}
        </p>
      </PopoverContent>
    </Popover>
  );
}
