import { useTranslation } from '@nocobase/i18n/client';
import {
  ChevronRightIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FolderIcon,
  FolderOpenIcon,
} from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { Link } from 'react-router';

import { ListFeedback } from '#components/list-feedback';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { cn } from 'cn';

import { type HelpArticle, type HelpNode, helpTree } from './tree.js';

/**
 * The help center's articles as the knowledge base orders them, beside the page from lg up and in a sheet below it: its articles, then each
 * folder with what it holds, the open article marked. It reads the same list as the home page.
 */
export function HelpNav({
  currentId,
  titled = true,
  onOpen,
}: {
  readonly currentId?: string;
  /** Its own "Contents" heading; in the sheet below lg the sheet's title says it. */
  readonly titled?: boolean;
  /** An article was opened from it, so the sheet it is in can close. */
  readonly onOpen?: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  const request = useListData<{ data: HelpArticle[] }>('publicHelp');
  const articles = request.data?.data;
  // Nothing while it loads or when the help center is closed, which the page says itself.
  if (!articles) return null;
  return (
    // The heading stays put while the list under it scrolls.
    <nav
      aria-label={t('helpCenter.navLabel')}
      className='flex min-h-0 flex-col gap-2 text-sm'
    >
      {titled ? (
        <h2 className='shrink-0 px-2 text-xs font-medium text-muted-foreground'>
          {t('helpCenter.navLabel')}
        </h2>
      ) : null}
      {articles.length ? (
        // Room on every side for a focused link's ring, which the scrolling would otherwise cut.
        <div className='-m-1 min-h-0 flex-1 overflow-y-auto p-1'>
          <NavLevel
            nodes={helpTree(articles)}
            currentId={currentId}
            depth={0}
            onOpen={onOpen}
          />
        </div>
      ) : (
        // No article published yet: said in the contents' place, not left a blank column or an empty card.
        <ListFeedback state='empty' empty={t('helpCenter.noArticles')} />
      )}
    </nav>
  );
}

const SHEETS = new Set(['csv', 'xls', 'xlsx', 'ods', 'tsv']);

/** An article's icon, or an uploaded file's by its kind: a sheet for a table, a plain page for anything else. */
export function HelpIcon({
  article,
  className,
}: {
  readonly article: HelpArticle;
  readonly className?: string;
}): ReactElement {
  const ext =
    article.kind === 'file'
      ? (article.filename?.split('.').at(-1)?.toLowerCase() ?? '')
      : null;
  if (ext === null) return <FileTextIcon aria-hidden className={className} />;
  return SHEETS.has(ext) ? (
    <FileSpreadsheetIcon aria-hidden className={className} />
  ) : (
    <FileIcon aria-hidden className={className} />
  );
}

function NavLevel({
  nodes,
  currentId,
  depth,
  onOpen,
}: {
  readonly nodes: readonly HelpNode[];
  readonly currentId?: string;
  readonly depth: number;
  readonly onOpen?: () => void;
}): ReactElement {
  return (
    <ul
      className={cn('flex flex-col gap-0.5', depth > 0 && 'ml-3 border-l pl-2')}
    >
      {nodes.map((node) => {
        if (node.kind !== 'article')
          return (
            <NavFolder
              key={`folder:${node.name}`}
              node={node}
              currentId={currentId}
              depth={depth}
              onOpen={onOpen}
            />
          );
        return (
          <li key={node.article.id}>
            <Link
              to={`/help/${node.article.id}`}
              aria-current={node.article.id === currentId ? 'page' : undefined}
              onClick={onOpen}
              className='flex items-start gap-2 rounded-md px-2 py-1.5 text-muted-foreground hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground'
            >
              <HelpIcon
                article={node.article}
                className='mt-0.5 size-4 shrink-0'
              />
              <span className='min-w-0'>{node.article.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A folder of the list: its name folds it away or opens it, open at first, as the knowledge base's tree is. */
function NavFolder({
  node,
  currentId,
  depth,
  onOpen,
}: {
  readonly node: HelpNode & { readonly kind: 'folder' };
  readonly currentId?: string;
  readonly depth: number;
  readonly onOpen?: () => void;
}): ReactElement {
  const [open, setOpen] = useState(true);
  const Icon = open ? FolderOpenIcon : FolderIcon;
  return (
    <li className='mt-2 flex flex-col gap-0.5'>
      <Button
        type='button'
        variant='link'
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className='flex h-auto items-center justify-start gap-2 rounded-md border-0 px-2 py-1 text-left font-medium whitespace-normal text-foreground hover:text-primary hover:no-underline'
      >
        <Icon aria-hidden className='size-4 shrink-0 text-muted-foreground' />
        <span className='min-w-0 flex-1'>{node.name}</span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-90',
          )}
        />
      </Button>
      {open ? (
        <NavLevel
          nodes={node.children}
          currentId={currentId}
          depth={depth + 1}
          onOpen={onOpen}
        />
      ) : null}
    </li>
  );
}
