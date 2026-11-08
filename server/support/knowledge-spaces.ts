// The knowledge base's two spaces. What is in the help space anyone may read, customers and the help center included, and
// customer-facing agents may use it. The internal space stays with the team.

export const HELP_SPACE = { scope: 'help', scopeId: '' } as const;
export const INTERNAL_SPACE = { scope: 'internal', scopeId: '' } as const;

/** Who the public help center reads as: nobody in particular, so it reaches only what anyone may read. */
export const HELP_CENTER_READER = { userId: 'help-center' } as const;
