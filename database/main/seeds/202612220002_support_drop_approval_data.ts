import { randomUUID } from 'node:crypto';

import { defineSeed } from '@nocobase/db';

// Business approvals are the approvals plugin's now (`202612220001_drop_support_approvals`), so what the earlier seeds
// and the application wrote for its own approvals goes. On a new installation those seeds run after every migration,
// and this one runs after them:
//
// - the approval items (202610300009, 202611070040) and the approval number counter (202610300009);
// - every grant of the `support.approvals` object, of its page and of the approval settings items, in roles
//   (202610300010, as converted by 202612210002), and the rules over that object;
// - the inbox notices of the three approval kinds, with the in-app items they became and the preferences people set
//   for those kinds;
// - what the demo dataset tracked of the old approvals (`supportDemoRecords` of collection `approvals`).
//
// Nothing here is restored by anything: running it again finds nothing left.

const APPROVALS = 'support.approvals';
const REMOVED_SETTINGS = ['support.approvalItems', 'support.approvalRules'];
const NOTICE_TYPES = ['approvalRequested', 'approvalDecided', 'approvalCommented'];

/** A stored JSON column may come back encoded once more than it was written. */
function decode(value: unknown): unknown {
  let current = value;
  while (typeof current === 'string') current = JSON.parse(current) as unknown;
  return current;
}

function isApprovalGrant(grant: unknown): boolean {
  const resource = (grant as { resource?: { type?: unknown; id?: unknown } })
    .resource;
  if (!resource || typeof resource.id !== 'string') return false;
  return (
    resource.id === APPROVALS ||
    (resource.type === 'settings' && REMOVED_SETTINGS.includes(resource.id))
  );
}

const chunks = <T>(items: readonly T[], size = 400): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

export default defineSeed({
  name: '202612220002_support_drop_approval_data',
  transaction: true,
  async run({ query }) {
    await query.deleteFrom('approvalItems').allowAllRows().execute();
    await query
      .deleteFrom('supportCounters')
      .where('key', '=', 'approvalNumber')
      .execute();

    const sets = await query
      .selectFrom('authorizationPermissionSets')
      .select(['id', 'grants'])
      .execute();
    for (const set of sets) {
      const stored = decode(set.grants);
      if (!Array.isArray(stored) || !stored.some(isApprovalGrant)) continue;
      await query
        .updateTable('authorizationPermissionSets')
        .set({
          grants: JSON.stringify(stored.filter((grant) => !isApprovalGrant(grant))),
          revision: randomUUID(),
          updatedAt: new Date(),
        })
        .where('id', '=', set.id)
        .execute();
    }
    for (const table of [
      'authorizationDefaultAccessRules',
      'authorizationRestrictionRules',
      'authorizationSharingRules',
    ])
      await query.deleteFrom(table).where('resourceId', '=', APPROVALS).execute();

    const notices = await query
      .selectFrom('supportNotices')
      .select('notificationId')
      .where('type', 'in', NOTICE_TYPES)
      .execute();
    const notificationIds = notices
      .map((notice) => notice.notificationId)
      .filter((id): id is string | number => id !== null && id !== undefined)
      .map(String);
    for (const part of chunks(notificationIds))
      await query
        .deleteFrom('notificationInAppItems')
        .where('notificationId', 'in', part)
        .execute();
    const kinds = NOTICE_TYPES.map((type) => `support.${type}`);
    await query
      .deleteFrom('notificationInAppItems')
      .where('kind', 'in', kinds)
      .execute();
    await query
      .deleteFrom('notificationPreferences')
      .where('kind', 'in', kinds)
      .execute();
    await query
      .deleteFrom('supportNotices')
      .where('type', 'in', NOTICE_TYPES)
      .execute();

    await query
      .deleteFrom('supportDemoRecords')
      .where('collection', '=', 'approvals')
      .execute();
  },
});
