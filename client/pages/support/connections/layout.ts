/**
 * How the cards of a group on the Connections page are laid out: four to a row on a wide screen, fewer as it narrows.
 * One class for every group, so their columns line up down the page. Below four, the columns come in where they did
 * before the groups shared a page (two from `md`, three from `xl`), and four start at 1400px rather than at `xl`:
 * beside the sidebar a card any narrower has no room for a channel's name next to its status and switch, and cuts it.
 * The width is written in rem (87.5rem), as the theme's breakpoints are: Tailwind orders width variants only among
 * one unit, and a pixel value here lost to `lg`.
 */
export const connectionCards =
  'grid gap-4 md:grid-cols-2 xl:grid-cols-3 min-[87.5rem]:grid-cols-4';
