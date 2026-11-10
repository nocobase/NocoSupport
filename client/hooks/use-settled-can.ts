import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useState } from 'react';

type CanCheck = Parameters<typeof useCan>[0];
type CanOptions = Parameters<typeof useCan>[1];
type CanResult = ReturnType<typeof useCan>;

/**
 * `useCan`, keeping its last answer while the permissions are read again. The platform's hook answers "pending, not
 * allowed" from the moment a permission change is announced until the new snapshot arrives, which is what a page
 * guard, a menu or a banner must not show for that moment: an administrator gaining a role mid-import saw the whole
 * page give way to "Loading page" for as long as the server took to answer. Only the first check of a requirement is
 * pending; a later one keeps showing the previous answer until it has the new one.
 */
export function useSettledCan(
  check: CanCheck,
  options?: CanOptions,
): CanResult {
  const result = useCan(check, options);
  const key =
    check === undefined
      ? ''
      : check === 'unrestricted'
        ? check
        : `${check.resource.type}:${check.resource.id}:${check.action}`;
  // The last settled answer, kept as state adjusted during render (React's pattern for state derived from props).
  const [last, setLast] = useState<{
    readonly key: string;
    readonly can: boolean;
  }>();
  if (!result.isPending && (last?.key !== key || last.can !== result.can))
    setLast({ key, can: result.can });
  const previous = last?.key === key ? last : undefined;
  return result.isPending && previous
    ? { ...result, can: previous.can, isPending: false }
    : result;
}
