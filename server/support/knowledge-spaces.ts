// Staff need knowledge grants for both spaces. Customers read help content through the public help center when
// it is open, and customer-facing agents may use the help space. The internal space stays with the team.
//
// A third space holds external documents (.agents/rules/knowledge-sources.md): pages of other websites, kept apart from
// what the team writes. It is not shown in the knowledge base nor in the help center; agents search it, and what they
// tell customers from it links the page it came from.

export const HELP_SPACE = { scope: 'help', scopeId: '' } as const;
export const INTERNAL_SPACE = { scope: 'internal', scopeId: '' } as const;
export const EXTERNAL_SPACE = { scope: 'external', scopeId: '' } as const;

/** Whether what a space holds may be told to customers: the help space's, and public websites'. */
export function isPublicScope(scope: string): boolean {
  return scope === HELP_SPACE.scope || scope === EXTERNAL_SPACE.scope;
}

/** Who the public help center reads as: nobody in particular, so it reaches only what anyone may read. */
export const HELP_CENTER_READER = { userId: 'help-center' } as const;
