// Warm the form on intent. The route loader still owns navigation and errors.
export function preloadNewTicket(): void {
  void import('./new.js').catch(() => undefined);
}
