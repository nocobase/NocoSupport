// The plugin's public client surface. The default export is the registration factory an application lists in its
// client/plugins.ts; it adds the Chats card to the page of every connection whose platform is for messaging, and binds
// the registry where a platform plugin names its platform's things.
export { default } from './plugin.js';
export { MessagingChatsTab } from './components/chats-tab.js';
export { MESSAGING_NS } from './constants.js';
export {
  DefaultMessagingPlatformRegistry,
  messagingPlatformsToken,
  type MessagingPlatformDefinition,
  type MessagingPlatformRegistry,
  type MessagingTerm,
} from './registry.js';
