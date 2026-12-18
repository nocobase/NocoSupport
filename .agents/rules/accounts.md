# Accounts

User accounts are the Users plugin's; this application decides what may happen to one through its role scope `customerPortal` (`customerAccountGuard` in `server/providers/support.ts`).

## Deleting an account

The Users plugin deletes an account only when some role scope implements both `assertCanDelete` and `onDelete`; this application's scope does, so `DELETE /api/users/:userId?confirm=true` (with `user` `delete`, and an operation key) works. It is refused while something still rests on the account:

- `CUSTOMER_ACCOUNT_DELETE`: a customer portal account. Portal access is turned off on the contact instead, which disables the account.
- `USER_HAS_OPEN_WORK`: the person owns an open ticket, a task not done, a company or a contact, is the approver of a pending approval, or is who an enabled external document source syncs as. Hand them over first (another administrator saves the source again, or turns it off).
- `SERVICE_ACCOUNT_IN_USE`: an API client or support mailbox still references the account, or a chat channel reserves it for reuse. Removing the integration applies to API clients and mailboxes. Each of the six chat channels keeps its own `serviceUserId` on its `support<Channel>Connections` row across disconnects and demo resets. The account stays protected and the channel reuses it when reconnected. The deletion guard uses the administrator's saved language for this explanation, falling back to the application default.

On deletion, `onDelete` removes what only served the account: its ticket participations, assistant conversation links and portal read marks. History, such as timeline entries, approval comments and edits (`approvalComments.authorId`, `approvalActivities.actorId`), settings changes and who started an evaluation (`supportEvalRuns.startedById`, `supportEvalJobs.startedById`), keeps naming it; the plugin keeps the identity, which can no longer sign in or appear in lists.

A new table holding a user id belongs in one of those two places: a reason to refuse while it holds open work, or a cleanup in `onDelete`. The user management pages offer no delete button; deletion is an administrator's API call for now.
