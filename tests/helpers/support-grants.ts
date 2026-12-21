import type { ResourceDefinition } from '@nocobase/authorization/core';

/**
 * The grant a permission set stores for a business object, from the records each action reaches by scope slot. An
 * action without scopes, such as Create of an object that names no other, is stored by its name alone.
 */
export function resourceGrant(
  resource: ResourceDefinition,
  actions: Readonly<Record<string, Readonly<Record<string, string>>>>,
) {
  return {
    resource: { type: 'resource' as const, id: resource.id },
    actions: Object.entries(actions).map(([action, scopes]) =>
      Object.keys(scopes).length
        ? { action, policy: { type: 'composite' as const, scopes } }
        : { action },
    ),
  };
}
