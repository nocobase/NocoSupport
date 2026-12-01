# Database

`migrations/` creates the plugin's one table, `wechatCursors`: the cursor each customer service account's messages are read from, per connection. Credentials are a row of `connections` (`@nocobase/app-plugin-connections`); chats and messages are in `@nocobase/app-plugin-messaging`'s tables. The plugin has no seeds.

Migration names contain `wechat` so they stay unique across the installing application. A merged migration is never edited; a later change is a new migration.
