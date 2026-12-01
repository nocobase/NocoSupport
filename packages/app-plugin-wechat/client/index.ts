// The plugin's public client surface. The default export is the registration factory an application lists in
// its client/plugins.ts; the form is registered on the Connections page by the plugin itself.
export { default } from './plugin.js';
export { WechatConnectionForm } from './components/connection-form.js';
export { WECHAT_NS, WECHAT_PLATFORM } from './constants.js';
