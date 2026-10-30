import type { ReactElement } from 'react';

import { CompanyServiceDialog } from './dialog.js';

/** Route `…/:companyId/services/:companyServiceId/edit`: edit one of the company's services (design I-3b). */
export default function EditCompanyServicePage(): ReactElement {
  return <CompanyServiceDialog mode='edit' />;
}
