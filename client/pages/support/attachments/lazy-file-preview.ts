import { lazy } from 'react';

export const FilePreviewDialog = lazy(async () => ({
  default: (await import('#extensions/nocobase-file-component-ui/index'))
    .FilePreviewDialog,
}));
