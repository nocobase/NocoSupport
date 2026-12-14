import { cn } from 'cn';

// The page's columns. From lg up the page itself holds still: it is exactly as tall as the content area, the screen less
// the header's h-16 in spacing units as a density preset scales it (the negative margins undo the page's padding), and
// each column scrolls apart. The side column is white from the top of the page to
// its bottom, against its right edge, as a company's page has it.
// `app-edge`: its side column stands against the page's right edge, which so keeps no scrollbar room (styles.css).
export const FIXED_PAGE =
  'app-edge lg:-my-8 lg:h-[calc(100svh-var(--spacing)*16)] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch';
export const COLUMNS = `grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] ${FIXED_PAGE}`;
// The same columns as the body of a drawer that shows the page (`RouteDrawer` `asPage`): as tall as the body, whose
// padding is the page's, rather than the screen less the header. The record's title (`conversation-head`) has the room
// above it that a settings page's has in a drawer (`SETTINGS_IN_DRAWER`), which centres its line on the drawer's Open
// in full and Close: on a page it has `pt-4`, which in a drawer stood a little under those two.
export const COLUMNS_IN_DRAWER =
  'grid items-start gap-6 lg:h-full lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:[&_.conversation-head]:pt-3.5';
// Opened from a list, the list's tickets come first from 74rem up (`BESIDE_QUEUE`), against the page's left edge. Below
// xl the list and the side column are narrower, so the conversation keeps the width it has at xl: a screen of 1200px, and
// the live demo the website embeds at that width, show the ticket beside its list too.
export const QUEUE_COLUMNS = `grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] min-[74rem]:grid-cols-[17rem_minmax(0,1fr)_16rem] xl:grid-cols-[20rem_minmax(0,1fr)_19rem] ${FIXED_PAGE}`;
// The same with the side column folded away (`TicketPage`'s Details toggle): the conversation takes its room. Folded by
// default below xl, where the three columns left the conversation narrow (from 2026-12-09).
export const QUEUE_COLUMNS_NO_SIDE = `grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] min-[74rem]:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)] ${FIXED_PAGE}`;
// What opens over a ticket or its list renders here: a dialog in its portal, a page anchored over the content area, neither
// in the flow. A route's loading placeholder would be, and would push the page about for the moment it shows: it is a
// `data-slot=loading` block as tall as the screen, with a `role=status` beside it, and a route shows it for at least one
// frame, while even a module already loaded resolves. In a fixed page's grid it took the rows and left the page blank.
export const OVER_PAGE_OUTLET =
  'contents [&>[role=status]]:hidden [&>[data-slot=loading]]:hidden';
// No scrollbar: its track would leave a strip beside the rows that the open ticket's and hovered row's colour stop short of.
export const QUEUE =
  'hidden min-[74rem]:-ml-8 min-[74rem]:block min-[74rem]:min-h-0 min-[74rem]:overflow-y-auto min-[74rem]:border-r min-[74rem]:pb-6 min-[74rem]:[scrollbar-width:none]';
// The conversation's column, half the page's padding above its title: the conversation scrolls, and the composer stays
// at the column's foot over it, through frosted glass, even under a short conversation.
export const MIDDLE =
  '-mt-3 flex min-w-0 flex-col gap-4 md:-mt-4 lg:mt-0 lg:min-h-0 lg:gap-0';
export const COMPOSER_FOOT = cn(
  'lg:sticky lg:bottom-0 lg:z-10 lg:mt-auto lg:pt-3 lg:pb-2',
  // The glass, on a layer reaching above the foot that fades in: the conversation melts into it, with no edge.
  'lg:before:pointer-events-none lg:before:absolute lg:before:inset-x-0 lg:before:-top-8 lg:before:bottom-0 lg:before:-z-10',
  'lg:before:bg-linear-to-t lg:before:from-background/90 lg:before:via-background/70 lg:before:to-transparent lg:before:backdrop-blur-sm',
  'lg:before:[mask-image:linear-gradient(to_top,black_55%,transparent)]',
);
// Below lg on a ticket's page: the composer's foot held at the bottom of the screen while the page scrolls, over the
// same glass as at lg, reaching the screen's edges and clear of a phone's home indicator. A ticket's, a task's and an
// approval's own pages; the portal's, and a drawer, keep theirs at the history's end.
export const COMPOSER_FOOT_PINNED = cn(
  // `mt-auto`: under a short history the foot stands at the bottom of the screen, not right after the last entry
  // (`PINNED_PAGE`); `-mb` takes back the page's padding under it, so it reaches the bottom there too.
  'max-lg:-mb-4 max-lg:mt-auto sm:max-lg:-mb-6 md:max-lg:-mb-8',
  // ui-component-exception: The foot keeps clear of a phone's home indicator, max(0.75rem, env(safe-area-inset-bottom)); the spacing scale cannot read the safe area.
  'max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:-mx-4 max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-lg:-mx-6 sm:max-lg:px-6',
  'max-lg:before:pointer-events-none max-lg:before:absolute max-lg:before:inset-x-0 max-lg:before:-top-8 max-lg:before:bottom-0 max-lg:before:-z-10',
  'max-lg:before:bg-linear-to-t max-lg:before:from-background/90 max-lg:before:via-background/70 max-lg:before:to-transparent max-lg:before:backdrop-blur-sm',
  'max-lg:before:[mask-image:linear-gradient(to_top,black_55%,transparent)]',
);
// Below lg on a record's own page with a pinned foot: the page at least as tall as the screen and its columns one
// stretched column, so the history (`PINNED_GROW` on the middle column while it shows, and on the conversation) takes
// the room a short one leaves and the foot reaches the bottom. Its own grid's `items-start` would leave each child its
// content's width.
export const PINNED_PAGE = 'max-lg:flex max-lg:min-h-full max-lg:flex-col';
export const PINNED_COLUMNS =
  'max-lg:flex max-lg:flex-1 max-lg:flex-col max-lg:items-stretch';
export const PINNED_GROW = 'max-lg:flex-1';
// `scroll-pt`: an entry scrolled to is not left under the title that stays above the conversation. Its scrollbar's
// room is kept whether or not it overflows, as the side column's is (`ASIDE`).
export const CONVERSATION =
  'flex min-w-0 flex-col gap-4 lg:min-h-0 lg:flex-1 lg:scroll-pt-28 lg:overflow-y-auto lg:[scrollbar-gutter:stable]';
// The title stays at the column's head while the conversation scrolls under it, through the same glass as the composer
// at its foot. The conversation's top padding is here, not on the column: a sticky element stops short of its scroller's.
// The glass is even over the whole head, however many lines it holds (a two-line title, its translation under it), and
// fades out only in the strip below it: faded by a share of its height, a tall head's last line let the conversation
// show through it.
export const CONVERSATION_HEAD = cn(
  // `conversation-head` styles nothing: it names the head for the drawer's columns to set its room above. No room below
  // it of its own: the column's gap alone parts it from the conversation, as much as `pt-4` parts it from the bar above.
  'conversation-head lg:sticky lg:top-0 lg:z-10 lg:pt-4',
  'lg:before:pointer-events-none lg:before:absolute lg:before:inset-x-0 lg:before:top-0 lg:before:-bottom-4 lg:before:-z-10',
  'lg:before:bg-background/90 lg:before:backdrop-blur-sm',
  'lg:before:[mask-image:linear-gradient(to_bottom,black_calc(100%_-_1rem),transparent)]',
);
// The conversation scrolls, and its foot's glass reaches, the whole middle of the page: over the gaps to the columns
// beside it, or the page's padding where there is none, with its contents kept in the column.
export const MIDDLE_EDGES = 'lg:-mr-6 lg:-ml-8 lg:pr-6 lg:pl-8';
export const MIDDLE_EDGES_BESIDE_QUEUE = cn(
  MIDDLE_EDGES,
  'min-[74rem]:-ml-6 min-[74rem]:pl-6',
);
// The side column of a ticket, a task or an approval: its cards close together, as every side column's are (styles.css),
// and as little padding at its ends. Like the conversation it keeps its scrollbar's room always: the bar is drawn only
// while scrolling, but its room taken only once the column overflows narrowed everything in it when something
// unfolded (a translation, a long note).
export const ASIDE =
  'flex min-w-0 flex-col gap-4 lg:-mr-8 lg:min-h-0 lg:overflow-y-auto lg:[scrollbar-gutter:stable] lg:border-l lg:bg-card lg:px-4 lg:py-4 lg:[--side-gutter:calc(var(--spacing)*4)]';
