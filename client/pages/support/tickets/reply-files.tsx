import { useTranslation } from '@nocobase/i18n/client';
import { AttachFilesField } from '../attachments/attach-files-field.js';
import type { PendingFiles } from '../attachments/use-pending-files.js';

export function ReplyFiles({
  pending,
  expired,
}: {
  pending: PendingFiles;
  expired: number;
}) {
  const { t } = useTranslation();
  return (
    <>
      {expired > 0 ? (
        <p className='text-sm text-muted-foreground'>
          {t('attachments.expiredDropped', { count: expired })}
        </p>
      ) : null}
      <AttachFilesField pending={pending} hideButton />
    </>
  );
}
