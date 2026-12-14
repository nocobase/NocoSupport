import { useApiClient, useService, useToaster } from '@nocobase/app-client';
import { clientFileRepositoryManagerToken } from '@nocobase/app-plugin-file/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Building2Icon, ImageUpIcon, Trash2Icon } from 'lucide-react';
import { type ReactElement, useMemo, useRef, useState } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '#components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#components/ui/dropdown-menu';
import { Spinner } from '#components/ui/spinner';
import { cn } from 'cn';

import { extensionOf } from '../attachments/format.js';
import { operationKey, UPLOADS_RESOURCE } from '../attachments/types.js';
import { reasonOf, statusOf } from '../errors.js';
import type { CompanyLogo as Logo, CompanySummary } from '../types.js';

// A company's logo: an uploaded image (`PUT`/`DELETE /companies/:id/logo`), read with the company. Without one, a
// muted building icon stands in. Square with rounded corners, so it reads as an organisation rather than a person's
// round avatar.

/** What the server takes as a logo; SVG is left out (its bytes are never served as an image). */
const LOGO_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};
const LOGO_ACCEPT = [...new Set(Object.values(LOGO_TYPES))].join(',');
/** The largest logo the server takes, in bytes. */
export const LOGO_MAX_SIZE = 2 * 1024 * 1024;

type LogoCompany = Pick<CompanySummary, 'id' | 'logo'>;

const SIZES = {
  // Before a name in a list row.
  sm: 'size-6 [&_svg]:size-3.5',
  // Beside a name and the line under it in a list, and a drawer's title.
  lg: 'size-10 [&_svg]:size-5',
  // Beside the company page's title and the line under it: as tall as the two, as the list's is beside its row's.
  xl: 'size-14 rounded-lg [&_svg]:size-7',
} as const;

/** The logo, or a building icon in its place. Decorative: the name is always beside it. */
export function CompanyLogo({
  company,
  size,
  className,
}: {
  readonly company: LogoCompany;
  readonly size: keyof typeof SIZES;
  readonly className?: string;
}): ReactElement {
  return (
    <Avatar
      aria-hidden
      data-slot='company-logo'
      className={cn(
        // No ring: the tinted square or the image marks it. The image and the icon's square are clipped to the logo's
        // corner, whatever size or corner a caller gives it.
        'overflow-hidden rounded-md after:hidden',
        SIZES[size],
        size === 'sm' && 'rounded-sm',
        className,
      )}
    >
      {company.logo ? (
        <AvatarImage
          src={company.logo.contentUrl}
          alt=''
          className='rounded-none bg-background object-contain'
        />
      ) : null}
      <AvatarFallback className='rounded-none'>
        <Building2Icon aria-hidden data-slot='company-logo-placeholder' />
      </AvatarFallback>
    </Avatar>
  );
}

/**
 * The logo beside the company page's title. With `editable` (the company's `edit`), it opens a menu to upload or
 * replace the logo, and to remove it; each says how it went in a toast.
 */
export function CompanyLogoControl({
  company,
  editable,
  onChange,
  size = 'lg',
}: {
  readonly company: LogoCompany;
  readonly editable: boolean;
  readonly size?: 'lg' | 'xl';
  /** The company's logo after a change: the new one, or null once removed. */
  readonly onChange: (logo: Logo | null) => void;
}): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const toaster = useToaster();
  const manager = useService(clientFileRepositoryManagerToken);
  const repository = useMemo(
    () => manager.repository(UPLOADS_RESOURCE),
    [manager],
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  if (!editable) return <CompanyLogo company={company} size={size} />;

  const path = `companies/${encodeURIComponent(company.id)}/logo`;
  const fail = (error: unknown, fallback: string): void => {
    const reason = reasonOf(error);
    const status = statusOf(error);
    const title =
      reason === 'LOGO_TOO_LARGE' ||
      reason === 'FILE_TOO_LARGE' ||
      status === 413
        ? t('companies.logo.tooLarge')
        : reason === 'LOGO_NOT_IMAGE' ||
            reason === 'FILE_TYPE_BLOCKED' ||
            reason === 'FILE_TYPE_MISMATCH'
          ? t('companies.logo.notImage')
          : status === 403
            ? t('companies.logo.forbidden')
            : fallback;
    toaster.show({ type: 'error', title });
  };

  const upload = async (file: File): Promise<void> => {
    if (!(extensionOf(file.name) in LOGO_TYPES)) {
      toaster.show({ type: 'error', title: t('companies.logo.notImage') });
      return;
    }
    if (file.size > LOGO_MAX_SIZE) {
      toaster.show({ type: 'error', title: t('companies.logo.tooLarge') });
      return;
    }
    setBusy(true);
    let uploadedId: string | undefined;
    try {
      const { record } = await repository.uploadOne({ file });
      uploadedId = String((record as { id: unknown }).id);
      const { data } = await api.request<{ data: Logo }>({
        path,
        method: 'PUT',
        headers: { 'Idempotency-Key': operationKey() },
        json: { fileId: uploadedId },
      });
      uploadedId = undefined;
      onChange(data);
      toaster.show({ type: 'success', title: t('companies.logo.updated') });
    } catch (error: unknown) {
      fail(error, t('companies.logo.failed'));
    } finally {
      // An upload that did not become the logo is the caller's own: deleted, best effort (else it expires).
      if (uploadedId)
        void repository
          .deleteOne({
            filter: { id: uploadedId },
            idempotencyKey: operationKey(),
          })
          .catch(() => undefined);
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.request({ path, method: 'DELETE' });
      onChange(null);
      toaster.show({ type: 'success', title: t('companies.logo.removed') });
    } catch (error: unknown) {
      fail(error, t('companies.logo.removeFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={busy}
          aria-label={t('companies.logo.change')}
          className='relative shrink-0 cursor-pointer rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default'
        >
          <CompanyLogo company={company} size={size} />
          {busy ? (
            <span className='absolute inset-0 flex items-center justify-center rounded-md bg-background/70'>
              <Spinner
                aria-label={t('companies.logo.uploading')}
                className='size-4'
              />
            </span>
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent align='start' className='w-auto min-w-48'>
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t('companies.logo.hint')}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => inputRef.current?.click()}>
              <ImageUpIcon />
              {company.logo
                ? t('companies.logo.replace')
                : t('companies.logo.upload')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          {company.logo ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => void remove()}
                >
                  <Trash2Icon />
                  {t('companies.logo.remove')}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={inputRef}
        type='file'
        accept={LOGO_ACCEPT}
        hidden
        tabIndex={-1}
        aria-hidden
        data-testid='company-logo-input'
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file may be picked again after a failure.
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
    </>
  );
}
