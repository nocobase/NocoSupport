import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { Button } from '#components/ui/button';
import { Spinner } from '#components/ui/spinner';

/** Under such a list while it has more; while they come it says so, and pressing again does nothing. */
export function LoadMoreRows({
  remaining,
  loading,
  onLoad,
}: {
  readonly remaining: number;
  readonly loading: boolean;
  readonly onLoad: () => void;
}): ReactElement | null {
  const { t } = useTranslation();
  if (remaining <= 0) return null;
  return (
    <Button
      type='button'
      variant='ghost'
      size='xs'
      // The words, not the button around them, line up with the rows above.
      className='-ml-2 self-start text-muted-foreground'
      aria-disabled={loading || undefined}
      onClick={() => {
        if (!loading) onLoad();
      }}
    >
      {loading ? <Spinner data-icon='inline-start' /> : null}
      {t('support.loadMore', { count: remaining })}
    </Button>
  );
}
