import type { ReactElement } from 'react';

import { CompanyServiceDialog } from './dialog.js';

/** Route `…/:companyId/services/new`: add a service to the company (design I-3). */
export default function NewCompanyServicePage(): ReactElement {
  return <CompanyServiceDialog mode='new' />;
}
