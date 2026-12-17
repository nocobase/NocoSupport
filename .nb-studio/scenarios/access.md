---
function: Sign-in and access
---

```json
[
  {
    "key": "access.role-landing",
    "title": "Reach the staff workspace after signing in",
    "expected": "Support staff land on My tickets. Members without a support role see instructions for getting access and no support queues.",
    "permission": true
  },
  {
    "key": "access.anonymous-redirect",
    "title": "Return to a protected ticket queue after signing in",
    "expected": "A signed-out visitor sees the sign-in form before any records and returns to the requested queue after signing in as an agent.",
    "permission": true
  },
  {
    "key": "access.register",
    "title": "Open registration while sign-up is disabled",
    "expected": "Visitors return to sign-in without a registration form.",
    "permission": true
  },
  {
    "key": "access.recovery",
    "title": "Get help signing in when password recovery is disabled",
    "expected": "The recovery page tells the visitor whom to contact."
  },
  {
    "key": "access.reset",
    "title": "Recover a forgotten password with a reset link",
    "expected": "The recipient can sign in using the replacement password and the old password no longer works.",
    "requires": [
      "mail"
    ]
  },
  {
    "key": "access.password",
    "title": "Change the signed-in account’s password",
    "expected": "A fresh sign-in accepts the new password and refuses the previous password."
  },
  {
    "key": "access.device",
    "title": "Authorize a device sign-in",
    "expected": "Only the device with the approved code receives access.",
    "requires": [
      "device"
    ]
  },
  {
    "key": "access.sign-out",
    "title": "Sign out from the account menu",
    "expected": "The session ends and the signed-in identity disappears."
  },
  {
    "key": "access.language",
    "title": "Switch the interface language",
    "expected": "The menu reflects the chosen language."
  },
  {
    "key": "access.theme",
    "title": "Customize the appearance of the workspace",
    "expected": "The appearance page and account menu reflect the same theme and color mode."
  }
]
```
