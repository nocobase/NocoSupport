# Support in Microsoft Teams

Customers open and follow tickets from a Teams channel, and support answers from the ticket. One deployment connects one bot. This covers channels only: a group chat has no threads to keep one ticket's messages apart.

How this channel compares with the other chats on files and on groups or channels that change: [What each chat channel keeps in step](support-chat-capabilities.md).

## How it works

- Someone in a bound channel mentions the bot: that opens a ticket, and the bot answers in the thread with its number.
- Whatever reaches the bot from that thread joins the ticket as a customer message, under the same rules as the portal: it resumes a paused ticket and reopens a finished one, however long ago it finished: a thread cannot be closed, so what is written there is always heard. A ticket merged into another goes on there.
- A support reply on the ticket goes back into the thread, in Markdown. Internal notes do not.
- Other conversation in the channel is dropped on arrival and never stored.

## Reaching customers in another organization

This is the part to plan first. Azure no longer lets you create multi-tenant bots; a new bot is single-tenant, and Microsoft's documentation does not say that one can be used from another tenant. The way across that it does document is a **shared channel** (Teams Connect): you add the app to a team of yours, share a channel with the customer's organization, and their people write there.

In a shared channel, Microsoft's permission for receiving every message does not apply, so **people there need to mention the bot in each message** for it to reach the ticket. In an ordinary channel of a team the app was added to, they do not. A multi-tenant bot created before August 2025 keeps working, and can be used by turning on its switch in settings.

## Setting it up

1. In the Azure portal, create an **Azure Bot** of the single-tenant type, turn on its Microsoft Teams channel, and add a client secret to its app registration.
2. In Settings → Microsoft Teams (`/settings/teams`), enter the Microsoft App ID, the secret and your tenant ID. They are checked by signing in with Microsoft before saving, and the secret is encrypted with the application's master keys (`secrets`), which must be configured. The bot is kept as a connection of `@nocobase/app-plugin-teams`, so it also shows on System settings › Connections › All connections, with its test and recent runs.
3. Copy the messaging endpoint the page then shows into the Azure Bot's configuration. Microsoft has no outbound connection for Teams, so this address must be public, over HTTPS, and `APP_PUBLIC_ORIGIN` should name it. It is `/webhooks/teams`, as it always was: a bot already pointing there keeps working. What arrives there is proved and kept in the connection's inbox, then handled within seconds; `/api/connections/<connection id>/webhook` reaches the same inbox. In tests the plugin's `teams` configuration section (formerly `supportTeams`) points `loginUrl`, `keysUrl` and `graphUrl` at a stand-in.
4. Download the app package from the same page and upload it to Teams, then add the app to a team. Its icons and names are plain; change them in the Teams Developer Portal if you like. The package's links point to this deployment's address, and Teams requires them to be HTTPS.

On installation, the channel selected by the installer appears under Service > Channels > Teams; bind it to a company there, and optionally a default contact for anyone the channel cannot name. Messages from before the binding are kept and picked up then. Nothing is said in the group while it waits; whoever may bind it (the channel's settings `update`, and the administrators) gets one inbox notice for it. A new ticket's confirmation in the group shows under the ticket's creation on its timeline, and a failed one is sent again from beside it.

## What to expect

- **Contacts.** A ticket goes under whoever asked. The first time someone writes, they are found by name among the bound company's employed contacts; with no single match, a contact is made for them under that name, and the channel's id for them is remembered (`supportImPeople`), so their later tickets go under the same contact. Only someone the channel cannot name falls back to the group's default contact, which is optional, or, without one, to a contact made under a placeholder. A contact's page shows every group channel that is on: who they are there, let go to make the next message match again, or someone who wrote in the company's groups matched to them by hand. What opens a ticket is unsigned, being its contact's own words; what is written in its thread is signed with the writer's name.
- **Colleagues.** Someone from your tenant who is not a guest writing in a ticket's thread is recorded as a support reply signed with their name, not as the customer: the customer read it, so it meets the response timers as any reply does, and it is not posted to the thread again. Teams says this when asked about the member; if it cannot say, the person counts as the customer. To try this alone, use a guest or an account in another tenant, because your own account's follow-ups count as support replies, not as the customer's.
- **Attachments.** Incoming inline images are downloaded with the bot token under the signed activity’s service URL. Incoming channel documents are read through Graph with the selected-site authorization below. Both follow the deployment’s upload count, size and blocked-type rules; refused files appear with a reason. Replies send small PNG/JPEG/static GIF images inline (this integration’s conservative 60 KB cap, at most 1024 × 1024 pixels). Other files, including larger or animated images, go to the specifically authorized channel folder as SharePoint links, subject to the deployment’s upload rules. Missing site/RSC permissions or permanent refusals leave files on the ticket and report their number to the customer. This is an authorization requirement, not a platform prohibition. The Microsoft inline-image limit is 1 MB, separate from the integration’s cautious inline cap. See [Microsoft’s inline image guide](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/agents-inline-images).

- **Long replies.** Teams takes about 80 KB in a message; a longer reply is cut there.
- **Mentions.** A reply pings nobody, whatever its words say.
- **Automatic replies.** What the bot says by itself is set under Automatic replies on this page: a new ticket's confirmation, which can be turned off, and the note under a reply whose attachments did not go. Each is kept in twelve languages, as a mailbox's acknowledgement is, and the customer gets the one in their language: the ticket's, else the agents' reading of it while translating is on, else the script it is plainly written in; English when none of these says. What the channel itself writes onto a ticket, such as "(sent a file)", is in the team's working language.
- **Failures.** A message that cannot be handled is retried over about an hour and a half, then shows under Service > Channels > Teams with a way to try again. A reply that cannot be sent is retried the same way when Microsoft asks for that (statuses 412, 429, 502, 503, 504), and otherwise tells the ticket's owner at once; it can be sent again from the ticket. Teams has no way to mark a send as a repeat, so if its answer is lost a reply can appear twice.
- **Downtime.** Microsoft does not keep what it could not deliver for long. What is written while the application is down may need writing again.

## Channel and team changes

Teams sends lifecycle activities to the existing messaging endpoint. Channel renames and team renames refresh the registered display name (`Team / Channel`). Deleting a channel removes only that channel. Deleting or archiving a team, uninstalling the app (`installationUpdate` with action `remove`), or removing the bot (`conversationUpdate.membersRemoved` containing the recipient bot) removes all registered channels in that team. Removing an ordinary member does not remove a channel.

Existing apps need no extra Graph permission, event subscription or replacement app package for these events: deploy the updated application, keep the Azure Bot messaging endpoint reachable, and keep the app installed in the team. The existing package's team scope is sufficient. Events still pass the same Bot Framework token and service URL verification as messages.

Removal drops waiting messages and unsent replies and disconnects ticket threads, while keeping tickets and their timelines. New replies are refused with the group-removed reason; internal notes remain available. Restoring or unarchiving a team does not restore company bindings or old ticket threads: mention the installed bot again and bind the channel again. Remove stale channels manually when events could not reach the endpoint during downtime.

Adding the app to a team registers only the channel selected during installation (`installationUpdate`, action `add`, using `conversation.id`); it can be bound before anyone writes. Other channels appear on their first relevant mention. An installation repeated by Microsoft preserves company bindings. Existing apps need no new permission or package: deploy this version; already installed teams can keep registering channels on their first mention. Ordinary app upgrades do not replay the installation event, so reinstall only if you need registration before the first mention. See [Microsoft's conversation and installation events](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/conversations/subscribe-to-conversation-events).

## Channel document authorization (new and existing apps)

Use the host tenant of the support channel. This integration requires **Sites.Selected** with **write** on each support channel’s actual SharePoint site, plus the app package’s **File.Read.Group** permission. It does not ask for tenant-wide file permissions. Site access covers all files in that selected site; it is not a folder-only grant.

1. In Entra admin center → App registrations → the bot app → API permissions, add Microsoft Graph **Application → Sites.Selected** and grant tenant administrator consent. Keep the host tenant ID in NocoSupport settings, including for legacy multi-tenant bots.
2. For each support channel, open Files → Open in SharePoint to identify its site. Standard channels share a team site; shared and private channels have their own sites. Grant the actual channel site, not just its parent team’s site.
3. A SharePoint Administrator (or higher) **who is also a member of the target site** uses an administrator tool, such as Graph Explorer, with **Sites.FullControl.All** to call `POST /sites/{siteId}/permissions` with the following body. That FullControl permission belongs to the administrator’s tool, never to the bot.

   ```json
   {
     "roles": ["write"],
     "grantedToIdentities": [
       { "application": { "id": "<bot-app-id>", "displayName": "NocoSupport" } }
     ]
   }
   ```

4. Download the updated app package (version 1.1.0) from Settings → Microsoft Teams. Update it in Teams and have each team owner accept **File.Read.Group**, alongside the existing **ChannelMessage.Read.Group**. Install the app in each supported shared/private channel as required by Teams. The bot file-consent feature is personal-chat-only and is not used for channels.
5. Test receiving and replying with a document in each ordinary and shared channel. Settings shows tenant consent only: it cannot establish the site write grant or RSC installation. Existing OAuth tokens can retain old roles until refreshed; allow up to their lifetime (normally one hour) after a consent change. Actual file operations determine access.

To revoke access, remove the app’s permission on the site (`DELETE /sites/{siteId}/permissions/{permissionId}`), or withdraw Sites.Selected tenant consent. A revoked site grant makes the next document operation fail even when the folder is cached. Small inline images keep working without Graph consent.

A file marker in the message text or a `text/html` activity attachment triggers document lookup. Graph sign-in, lookup or download failure leaves the customer’s text on the ticket and records the document as `FILE_NOT_FETCHED`, as for an inline image that cannot be fetched. Receiving first reads the Graph message’s reference attachments and resolves their SharePoint URLs through `/shares/…/driveItem`. If that lookup is refused, a fallback can resolve only paths beneath that channel’s authorized files folder; it does not broaden permissions. Downloads follow at most one validated HTTPS Microsoft download redirect, without forwarding the Graph token, and enforce streaming size limits.

Outgoing files use an application-owned `NocoSupport-<delivery-id>-<file-id>.<extension>` target name so a retry can reuse an upload whose response was lost. Upload completion and link-post completion are saved separately in the existing delivery payload. Confirmed steps are skipped; a lost Bot Framework post response can still leave an uncertain send. Links use existing channel membership, not anonymous sharing. External members’ ability to open them also depends on tenant sharing policies.

Real-tenant verification is still required for shares resolution under Sites.Selected, the fallback with actual channel URLs, app-package RSC upgrades and external members opening links. No real tenant was available during development; local tests simulate Microsoft’s API and do not establish these platform outcomes.

Official references: [Selected permissions](https://learn.microsoft.com/en-us/graph/permissions-selected-overview), [administrator role and membership requirements](https://learn.microsoft.com/en-us/graph/api/site-post-permissions), [channel folder](https://learn.microsoft.com/en-us/graph/api/channel-get-filesfolder), [content download](https://learn.microsoft.com/en-us/graph/api/driveitem-get-content), [single-request upload](https://learn.microsoft.com/en-us/graph/api/driveitem-put-content).
