/**
 * How the cards of a group on the Connections page are laid out: three to a row on a wide screen, fewer as it narrows.
 * One class for every group, so their columns line up down the page. The page keeps to the settings column
 * (`settingsPage`), which a fourth column would cut into cards with no room for a channel's name next to its status
 * and switch; so the columns stop at three, coming in where they always did (two from `md`, three from `xl`).
 */
export const connectionCards = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3';
