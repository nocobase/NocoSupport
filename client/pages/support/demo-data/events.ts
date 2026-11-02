/**
 * The Demo data page starts an import or a removal; the banner above every page (`banner.tsx`) asks for the status
 * again when it hears this, so it shows the progress at once instead of only after the next page load.
 */
const DEMO_DATA_CHANGED = 'nocosupport:demo-data-changed';

export function announceDemoDataChange(): void {
  window.dispatchEvent(new Event(DEMO_DATA_CHANGED));
}

export function onDemoDataChange(listener: () => void): () => void {
  window.addEventListener(DEMO_DATA_CHANGED, listener);
  return () => window.removeEventListener(DEMO_DATA_CHANGED, listener);
}
