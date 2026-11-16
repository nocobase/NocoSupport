import type {
  AppAuthorization,
  AuthorizationContext,
} from '@nocobase/app-plugin-authorization/server';

/**
 * A person's grants when nobody is signed in as them, such as for a run that reads as whoever turned it on: the same
 * subjects the request middleware adds — every signed-in user, and whatever their memberships bring, such as a team —
 * so a grant they hold only through a team counts here as it does on their own pages.
 */
export async function readerAuthorization(
  authorization: Pick<AppAuthorization, 'for' | 'subjects'>,
  userId: string,
): Promise<AuthorizationContext> {
  const principal = { type: 'user', id: userId };
  return authorization.for({
    principal,
    subjects: [
      { type: 'authenticated', id: '*' },
      ...(await authorization.subjects.resolveFor(principal)),
    ],
  });
}
