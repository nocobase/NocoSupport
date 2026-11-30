import { createContext, useContext } from 'react';

/**
 * Where a translate control stands on a phone, where a message or a title keeps one More menu rather than a row of
 * icons: in that menu as its Translate submenu (`menu`), or outside it saying only that a first translation is on its
 * way (`status`), as it is said beside the More button. What else stands beside the More button reads it too.
 */
export type TranslatePlace = 'menu' | 'status';
export const TranslatePlaceContext = createContext<TranslatePlace | null>(null);

/** Where what stands beside a message's More button is put: by itself, in the menu (a phone), or nowhere said. */
export function useTranslatePlace(): TranslatePlace | null {
  return useContext(TranslatePlaceContext);
}
