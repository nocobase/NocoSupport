import { useApiClient } from '@nocobase/app-client';
import { useEffect, useState } from 'react';

import {
  type GithubRepository,
  useRememberedRepositories,
} from './remembered-repositories.js';

/**
 * The repositories to offer, as the default or for the agents: those of the token being typed, once typing pauses, or of the saved one.
 * Settings read them themselves, as the list tasks use knows only the saved token, and only once it is saved.
 */
export function useRepoOptions(
  typed: string,
  saved: boolean,
): readonly GithubRepository[] {
  const api = useApiClient();
  // Each answer with the token it is for: '' for the saved one.
  const [answer, setAnswer] = useState<{
    readonly token: string;
    readonly list: readonly GithubRepository[];
  }>();
  useEffect(() => {
    if (!typed && !saved) return;
    let current = true;
    const timer = window.setTimeout(
      () => {
        api
          .request<{ data: readonly GithubRepository[] }>({
            path: 'supportGithub/repositories',
            method: 'POST',
            json: typed ? { token: typed } : {},
          })
          .then(
            (answered) => {
              if (current) setAnswer({ token: typed, list: answered.data });
            },
            // Only suggestions: the field still takes a name typed.
            () => {
              if (current) setAnswer({ token: typed, list: [] });
            },
          );
      },
      typed ? 400 : 0,
    );
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [api, typed, saved]);
  const mine = answer?.token === typed ? answer.list : undefined;
  // The saved token's list is remembered across visits; a token being typed is another's, until it is saved.
  const savedList = useRememberedRepositories(
    'supportGithub/repositories',
    !typed && saved ? mine : undefined,
  );
  if (typed) return mine ?? [];
  return saved ? savedList : [];
}
