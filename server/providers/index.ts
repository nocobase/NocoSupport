import TestDataProvider from '../test-data/provider.js';
import ApprovalsProvider from './approvals.js';
import ConversationSharingProvider from './conversation-sharing.js';
import DemoProvider from './demo.js';
import SupportDemoModeProvider from './support-demo-mode.js';
import SupportSampleDataProvider from './support-sample-data.js';
import FilesProvider from './files.js';
import RetiredSchedulesProvider from './retired-schedules.js';
import InboxProvider from './inbox.js';
import SupportChannelNotificationsProvider from './support-channel-notifications.js';
import LifecycleProvider from './lifecycles.js';
import SubmissionProvider from './submission.js';
import SupportMailProvider from './support-mail.js';
import SupportFeishuProvider from './support-feishu.js';
import SupportGithubProvider from './support-github.js';
import SupportLinearProvider from './support-linear.js';
import SupportJiraProvider from './support-jira.js';
import SupportStudioProvider from './support-studio.js';
import SupportExternalProvider from './support-external.js';
import SupportSlackProvider from './support-slack.js';
import SupportMessagingProvider from './support-messaging.js';
import SupportWebhooksProvider from './support-webhooks.js';
import SupportWhatsappProvider from './support-whatsapp.js';
import SupportDiscordProvider from './support-discord.js';
import SupportTeamsProvider from './support-teams.js';
import SupportWechatProvider from './support-wechat.js';
import SupportProvider from './support.js';
import SupportLiveProvider from './support-live.js';
import SupportAgentsProvider from './support-agents.js';
import SupportKnowledgeProvider from './support-knowledge.js';
import SupportKnowledgeSourcesProvider from './support-knowledge-sources.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  LifecycleProvider,
  SupportProvider,
  ApprovalsProvider,
  InboxProvider,
  SupportChannelNotificationsProvider,
  SupportLiveProvider,
  FilesProvider,
  SupportMailProvider,
  SupportWebhooksProvider,
  SupportMessagingProvider,
  SupportFeishuProvider,
  SupportSlackProvider,
  SupportWhatsappProvider,
  SupportDiscordProvider,
  SupportTeamsProvider,
  SupportWechatProvider,
  SupportGithubProvider,
  SupportLinearProvider,
  SupportJiraProvider,
  SupportStudioProvider,
  SupportExternalProvider,
  SupportKnowledgeProvider,
  SupportKnowledgeSourcesProvider,
  SupportAgentsProvider,
  DemoProvider,
  SupportDemoModeProvider,
  SupportSampleDataProvider,
  ConversationSharingProvider,
  RetiredSchedulesProvider,
  // Application change: the test dataset (server/test-data/), last so every service it creates records
  // through is ready; it does nothing unless APP_TEST_DATA is set.
  TestDataProvider,
];

export default serviceProviders;
