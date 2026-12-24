---
function: System settings
---

```json
[
  {
    "key": "settings.visibility-by-role",
    "title": "Find the settings available to a staff role",
    "expected": "Administrators can open Users and Plugins. Supervisors see support configuration and agents cannot manage services.",
    "permission": true
  },
  {
    "key": "settings.assign-role",
    "title": "Give a staff member the agent role",
    "expected": "The member can open My tickets after assignment. A supervisor cannot assign staff roles.",
    "permission": true
  },
  {
    "key": "settings.role-business-operations",
    "title": "An administrator changes what a role may do with tickets and customers",
    "expected": "The role's Operations tab lists Tickets, Tasks, Approvals, Companies, Contacts and Customers' services, each action with a description. A changed action or data scope is still shown after saving and reopening the role.",
    "permission": true
  },
  {
    "key": "settings.role-empty-page-warning",
    "title": "An administrator sees which open pages a role cannot use",
    "expected": "With View on Tickets turned off, My tickets and All tickets are marked Opens empty and a warning offers to turn View back on.",
    "permission": true
  },
  {
    "key": "settings.agent-settings",
    "title": "Switch automatic triage on or off",
    "expected": "Agent settings show whether incoming tickets will be tagged and prioritized automatically.",
    "permission": true
  },
  {
    "key": "settings.api-key",
    "title": "Issue an API key for a company",
    "expected": "The supervisor sees the secret once. Agents cannot manage access.",
    "permission": true
  },
  {
    "key": "settings.pending-mail",
    "title": "Turn pending mail into a ticket",
    "expected": "The claimed message leaves the pending queue and its contents appear on a ticket. Only mailbox managers can change the mailbox settings.",
    "permission": true,
    "requires": ["mail"]
  },
  {
    "key": "settings.users",
    "title": "Create a staff account",
    "expected": "The new account can be found by its unique username in Users.",
    "permission": true
  },
  {
    "key": "settings.edit-user",
    "title": "Update a staff member’s display name",
    "expected": "The revised name is visible in User management.",
    "permission": true
  },
  {
    "key": "settings.chat-service-account",
    "title": "Check why a chat service account cannot be deleted",
    "expected": "The administrator sees that the channel keeps the account for reconnection, whether the channel is connected or disconnected.",
    "permission": true
  },
  {
    "key": "settings.remove-user",
    "title": "Delete an unused staff account",
    "expected": "An unused account can be deleted while an account with business dependencies is protected.",
    "permission": true
  },
  {
    "key": "settings.role",
    "title": "Define a support role",
    "expected": "The saved role lists its selected page and business permissions.",
    "permission": true
  },
  {
    "key": "settings.edit-role",
    "title": "Change a role’s page access",
    "expected": "Reopening the role editor shows the revised page grants.",
    "permission": true
  },
  {
    "key": "settings.delete-role",
    "title": "Remove an unused custom role",
    "expected": "The retired role no longer appears in the role list.",
    "permission": true
  },
  {
    "key": "settings.rules",
    "title": "Limit access to records with a data rule",
    "expected": "The rule editor retains the selected object, scope and conditions.",
    "permission": true
  },
  {
    "key": "settings.auth",
    "title": "Configure staff sign-in options",
    "expected": "The authentication settings show the saved sign-in policy.",
    "permission": true
  },
  {
    "key": "settings.database",
    "title": "Inspect a database table",
    "expected": "The administrator sees the selected table’s actual fields.",
    "permission": true
  },
  {
    "key": "settings.plugins",
    "title": "Find an installed plugin",
    "expected": "The Plugins page identifies the selected plugin and its registered capabilities.",
    "permission": true
  },
  {
    "key": "settings.files",
    "title": "Adjust upload restrictions",
    "expected": "The file settings retain the updated upload limits.",
    "permission": true
  },
  {
    "key": "settings.schedule",
    "title": "Inspect a scheduled job",
    "expected": "The scheduler shows the selected job’s current status.",
    "permission": true
  },
  {
    "key": "settings.notifications",
    "title": "Review a notification template",
    "expected": "The selected notification type shows the configured message.",
    "permission": true
  },
  {
    "key": "settings.language",
    "title": "Choose the application’s available languages",
    "expected": "The language settings retain the selection.",
    "permission": true
  },
  {
    "key": "settings.model",
    "title": "Register a model service",
    "expected": "Models lists the service and the models it offers.",
    "permission": true
  },
  {
    "key": "settings.usage",
    "title": "Review model usage",
    "expected": "The usage page shows activity for the selected period or reports no activity.",
    "permission": true
  },
  {
    "key": "settings.skills",
    "title": "Edit an agent skill",
    "expected": "The skill library reopens the saved instructions.",
    "permission": true
  },
  {
    "key": "settings.demo",
    "title": "Load the sample workspace",
    "expected": "The sample dataset contains linked customers and tickets.",
    "permission": true
  },
  {
    "key": "settings.clear-demo",
    "title": "Remove sample data",
    "expected": "Sample records disappear and unrelated business records remain.",
    "permission": true
  },
  {
    "key": "settings.logs",
    "title": "Trace an in-app notification",
    "expected": "The log lists the delivery status of the selected notification.",
    "permission": true
  },
  {
    "key": "settings.default-access",
    "title": "Review the baseline access for an object",
    "expected": "The access page shows the current default for the selected object.",
    "permission": true
  },
  {
    "key": "settings.security",
    "title": "Review personal account security",
    "expected": "The security page shows the available sign-in controls."
  },
  {
    "key": "settings.logo",
    "title": "Change the application logo",
    "expected": "The new logo appears on the sign-in screen after saving in Appearance.",
    "permission": true
  },
  {
    "key": "settings.favicon",
    "title": "Restore the default browser tab icon",
    "expected": "Appearance shows the default icon and the browser tab uses it after reload.",
    "permission": true
  },
  {
    "key": "settings.mail-log",
    "title": "Trace a mailbox synchronization",
    "expected": "The selected mailbox’s log shows its last synchronization result.",
    "permission": true
  },
  {
    "key": "settings.disable-user",
    "title": "Suspend a staff account",
    "expected": "Users shows the account as disabled and the person cannot sign in.",
    "permission": true
  },
  {
    "key": "settings.enable-user",
    "title": "Restore a suspended staff account",
    "expected": "The enabled account can sign in again with its existing roles.",
    "permission": true
  },
  {
    "key": "settings.invite",
    "title": "Invite a colleague",
    "expected": "The invitations list shows a pending invitation for the selected address.",
    "permission": true
  },
  {
    "key": "settings.cancel-invite",
    "title": "Cancel a pending invitation",
    "expected": "The invitation can no longer be accepted.",
    "permission": true
  },
  {
    "key": "settings.restrict",
    "title": "Limit record visibility with a restriction rule",
    "expected": "The saved rule narrows the matching member’s visible records to the configured range.",
    "permission": true
  },
  {
    "key": "settings.inspect",
    "title": "Explain a member’s access",
    "expected": "The permission inspector shows the decision and applicable grants for the selected operation.",
    "permission": true
  },
  {
    "key": "settings.watermark",
    "title": "Set a workspace watermark",
    "expected": "The saved watermark appears on the workspace for the configured audience.",
    "permission": true
  },
  {
    "key": "settings.system-key",
    "title": "Create a scoped system API key",
    "expected": "The system key list shows the new key with its selected permissions.",
    "permission": true
  },
  {
    "key": "settings.disable-key",
    "title": "Suspend a system API key",
    "expected": "The key remains listed as disabled until an administrator enables it again.",
    "permission": true
  },
  {
    "key": "settings.channel",
    "title": "Configure a notification channel",
    "expected": "The channel list shows the saved delivery destination.",
    "permission": true
  },
  {
    "key": "settings.retry-delivery",
    "title": "Retry a failed notification",
    "expected": "The delivery log shows the result of the new attempt.",
    "permission": true
  },
  {
    "key": "settings.pause-job",
    "title": "Pause scheduled work",
    "expected": "The selected schedule remains disabled after reopening the list.",
    "permission": true
  },
  {
    "key": "settings.resume-job",
    "title": "Resume scheduled work",
    "expected": "The reenabled schedule shows its next run.",
    "permission": true
  },
  {
    "key": "settings.run-job",
    "title": "Run a scheduled job on demand",
    "expected": "The job history lists the new run and its status.",
    "permission": true
  },
  {
    "key": "settings.skill-restore",
    "title": "Restore a previous skill version",
    "expected": "The active skill contains the selected earlier instructions.",
    "permission": true
  }
]
```
