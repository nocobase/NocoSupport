import { useTranslation } from '@nocobase/i18n/client';
import { PanelLeftIcon, SearchIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { BrandWatermark } from '#components/brand-watermark';
import { cn } from 'cn';
import { Button } from '#components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#components/ui/input-group';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '#components/ui/sheet';

import { AppBrand } from '../../layouts/components/app-brand.js';
import { LayoutHeader } from '../../layouts/components/layout-header.js';
import { HelpNav } from './nav.js';

/**
 * The help center's frame, for anyone with no account: the brand and the help center's name in a header, and the
 * brand's corner gradient behind the page, as the portal has it. From lg up its articles are listed beside the page, in
 * the knowledge base's order, as a documentation site has them (`HelpNav`).
 */
export function HelpShell({
  children,
  currentId,
}: {
  readonly children: ReactNode;
  /** The article open, marked in the list beside the page. */
  readonly currentId?: string;
}): ReactElement {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = t('helpCenter.title');
  }, [t]);
  return (
    <div className='flex min-h-svh flex-col bg-background'>
      <LayoutHeader className='sticky top-0 z-40 gap-3'>
        <div className='flex min-w-0 items-center gap-3'>
          <HelpNavSheet currentId={currentId} />
          <AppBrand to='/help' />
          <span aria-hidden='true' className='h-4 w-px shrink-0 bg-border' />
          <span className='truncate text-sm font-medium'>
            {t('helpCenter.title')}
          </span>
        </div>
        <HeaderSearch />
      </LayoutHeader>
      <main className='app-brand-surface relative isolate min-w-0 flex-1'>
        <BrandWatermark className='-z-10' />
        <div className='mx-auto flex w-full max-w-7xl gap-10 px-4 py-6 sm:px-6 sm:py-8 lg:pb-4'>
          {/* Held below the header (4rem) and the page's top padding (2rem), and no taller than what is left above the
              page's bottom padding (1rem from lg up), its rule running that whole height: any taller and that
              padding's edge pushes it up as the page reaches its end. Its list scrolls under its heading (`HelpNav`);
              a rule sets it off from the page. */}
          <aside className='sticky top-24 hidden h-[calc(100svh-7rem)] w-64 shrink-0 self-start border-r pr-4 lg:flex lg:flex-col'>
            <HelpNav currentId={currentId} />
          </aside>
          <div className='flex min-w-0 flex-1 flex-col gap-10'>{children}</div>
        </div>
      </main>
    </div>
  );
}

/** Below lg, where the contents are not beside the page: a button at the header's start opening them from the left. */
function HelpNavSheet({
  currentId,
}: {
  readonly currentId?: string;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type='button'
        variant='ghost'
        size='icon'
        className='-mr-1 lg:hidden'
        aria-label={t('helpCenter.openNav')}
        onClick={() => setOpen(true)}
      >
        <PanelLeftIcon />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side='left' className='gap-0 lg:hidden'>
          <SheetHeader>
            <SheetTitle>{t('helpCenter.navLabel')}</SheetTitle>
          </SheetHeader>
          <div className='min-h-0 flex-1 overflow-y-auto px-2 pb-6'>
            <HelpNav
              currentId={currentId}
              titled={false}
              onOpen={() => setOpen(false)}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/**
 * The header's search, whose words, on Enter, open the help center's results for them (`/help?q=`): from sm up a box
 * at the header's end; below sm, with no room for one, an icon that opens the box over the whole header, and a way to
 * close it again.
 */
function HeaderSearch(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <>
      <form
        role='search'
        className={cn(
          'ml-auto hidden w-64 sm:block',
          open &&
            'max-sm:absolute max-sm:inset-0 max-sm:z-10 max-sm:flex max-sm:w-auto max-sm:items-center max-sm:gap-2 max-sm:bg-background max-sm:px-3',
        )}
        onSubmit={(event) => {
          event.preventDefault();
          const q = text.trim();
          // Handed to the results, which show the words: the box is left empty for the next search.
          setText('');
          setOpen(false);
          void navigate(q ? `/help?q=${encodeURIComponent(q)}` : '/help');
        }}
      >
        <InputGroup className='bg-card'>
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t('helpCenter.search')}
            placeholder={t('helpCenter.search')}
            value={text}
            // Opened by the icon below sm: ready to type in.
            autoFocus={open}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false);
            }}
          />
        </InputGroup>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='shrink-0 sm:hidden'
          onClick={() => setOpen(false)}
        >
          {t('actions.cancel')}
        </Button>
      </form>
      <Button
        type='button'
        variant='ghost'
        size='icon'
        className='ml-auto sm:hidden'
        aria-label={t('helpCenter.search')}
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <SearchIcon />
      </Button>
    </>
  );
}
