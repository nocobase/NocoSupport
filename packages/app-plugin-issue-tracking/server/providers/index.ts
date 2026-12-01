import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { IssueTrackingProvider } from './issue-tracking.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  IssueTrackingProvider,
];

export default serviceProviders;
