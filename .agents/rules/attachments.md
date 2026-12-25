# Attachments

Read this when changing what may be uploaded, or adding an administration page for files.

## The upload policy is fixed

Every upload — staff, the customer portal, mail, the chat channels and the API — is held to `UPLOAD_POLICY` in `server/support/files.ts`: 20 MB a file, ten files to a record (a message, a note, a ticket; for a company, ten to a batch), and a list of blocked extensions (programs, scripts and active web content; a web page is accepted and only ever downloaded). Unattached uploads are deleted 24 hours after upload (`UNATTACHED_RETENTION_HOURS`). Clients read the policy from `GET /uploadPolicy` and `GET /portal/uploadPolicy` and the server checks every upload against it again. A business approval's attachments are stored by the approvals plugin, whose upload route is ejected to hold them to the same policy (`fileRefusal()`, `.agents/rules/approvals.md`).

Each person, a portal customer or a colleague, has one upload rate and one allowance for live unattached files across single and batch uploads. The three upload settings in `supportApi` govern these limits too, each person in a rate window of their own; a colleague may send four times as many a minute (`COLLEAGUE_UPLOADS` in `server/routes/files.ts`), since pasting an article uploads its pictures at once. Check portal admission and the portal switch before serving even the uploader's own pending files. A removed contact's account remains a customer account.

Until 2026-11-30 the policy was a support setting (`uploads`) with a page in System settings › Business › Attachments (upload rules, the storage status, and every file's metadata with deletion of unattached uploads), behind the settings item `support.attachments`. The user had it removed: few teams would ever change the limits. This is a deliberate departure from the AGENTS.md rule that a used capability ships its administration surface; do not bring the page back unless asked.

- Changing a limit is a code change to `UPLOAD_POLICY`; nothing reads a stored `uploads` setting any more, and one left in `supportSettings` is ignored.
- Seeds `202610300015` and `202610300016` still grant `support.attachments` on a new installation; `202611300400_support_drop_attachments_grant` runs after them and takes it out of every permission set. Keep the three together.
- There is no list of every file any more; a file is reached through the record it belongs to, under that record's rules.
