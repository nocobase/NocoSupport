---
function: Reports and evaluations
---

```json
[
  {
    "key": "insights.period",
    "title": "Review support performance for a period",
    "expected": "The selected period shows ticket and response metrics.",
    "permission": true
  },
  {
    "key": "insights.themes",
    "title": "Explore the weekly support summary",
    "expected": "Each theme links to the tickets and companies behind it.",
    "permission": true
  },
  {
    "key": "insights.problems",
    "title": "Find recurring issues",
    "expected": "The report ranks problems with links to related work.",
    "permission": true
  },
  {
    "key": "insights.runs",
    "title": "Diagnose an unsuccessful run",
    "expected": "The capability history identifies the run and why it failed.",
    "permission": true
  },
  {
    "key": "insights.reply-mode",
    "title": "Filter reply history by mode",
    "expected": "Only replies in the selected mode appear. Trial results include legacy test runs, and unreadable results are omitted.",
    "permission": true
  },
  {
    "key": "insights.direct-rejections",
    "title": "Review why automatic replies were rejected",
    "expected": "Each rejected direct reply counts once under its last recorded cause, either a staff flag or a customer request for a person.",
    "permission": true
  },
  {
    "key": "insights.review",
    "title": "Review automatic triage decisions",
    "expected": "The results show which automatic changes the team retained.",
    "permission": true
  },
  {
    "key": "insights.cases",
    "title": "Inspect evaluation criteria",
    "expected": "A selected case reveals its input and expected result.",
    "permission": true
  },
  {
    "key": "insights.evaluate",
    "title": "Start an evaluation",
    "expected": "The evaluation shows progress before recording its result.",
    "permission": true
  },
  {
    "key": "insights.selected-cases",
    "title": "Evaluate a subset of cases",
    "expected": "The evaluation report lists only the requested cases and scores only their attempts."
  },
  {
    "key": "insights.unavailable-model",
    "title": "Review an evaluation stopped by a model configuration, authentication, or quota error",
    "expected": "The evaluation history shows an unverified result with no score and marks unfinished attempts as not run.",
    "permission": true
  },
  {
    "key": "insights.invalid-model",
    "title": "Run an evaluation with a malformed model name on the command line",
    "expected": "The command reports INVALID_MODEL and asks for a service/model value before starting the evaluation."
  },
  {
    "key": "insights.cancel",
    "title": "Cancel a running evaluation",
    "expected": "The evaluation stops before its next model call.",
    "permission": true
  },
  {
    "key": "insights.history",
    "title": "Compare evaluation results",
    "expected": "The set history opens a past run with its case results.",
    "permission": true
  },
  {
    "key": "insights.background",
    "title": "Set the assistant’s working context",
    "expected": "The saved basics contain the new background.",
    "permission": true
  }
]
```
