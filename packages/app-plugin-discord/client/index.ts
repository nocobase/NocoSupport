// The plugin's public client surface. The default export is the registration factory an application lists in
// its client/plugins.ts; the form is registered on the Connections page by the plugin itself.
export { default } from './plugin.js';
export { DiscordConnectionForm } from './components/connection-form.js';
export { DiscordWebhookConnectionForm } from './components/webhook-form.js';
export {
  DISCORD_NS,
  DISCORD_PLATFORM,
  DISCORD_WEBHOOK_PLATFORM,
  inviteUrl,
} from './constants.js';
