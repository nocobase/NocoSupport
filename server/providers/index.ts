import DemoProvider from './demo.js';
import FilesProvider from './files.js';
import InboxProvider from './inbox.js';
import LifecycleProvider from './lifecycles.js';
import SubmissionProvider from './submission.js';
import SupportMailProvider from './support-mail.js';
import SupportFeishuProvider from './support-feishu.js';
import SupportSlackProvider from './support-slack.js';
import SupportWebhooksProvider from './support-webhooks.js';
import SupportWhatsappProvider from './support-whatsapp.js';
import SupportDiscordProvider from './support-discord.js';
import SupportProvider from './support.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  LifecycleProvider,
  SupportProvider,
  InboxProvider,
  FilesProvider,
  SupportMailProvider,
  SupportWebhooksProvider,
  SupportFeishuProvider,
  SupportSlackProvider,
  SupportWhatsappProvider,
  SupportDiscordProvider,
  DemoProvider,
];

export default serviceProviders;
