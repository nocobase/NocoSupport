---
name: Fine-grained GitHub PATs can require an issue search type
description: The original NocoSupport connection returned 422 for a mixed issue and pull request search with a fine-grained PAT.
type: feedback
modified: 2026-11-25
---

A repository-scoped search for `scheduled task duplicate execution` returned HTTP 422 on a real fine-grained PAT connection. Adding `is:issue` returned issue #6155. The same mixed query succeeded on the public API.

**Why:** GitHub's search documentation describes the restriction for GitHub App user access tokens. The original NocoSupport connection reproduced it with a fine-grained PAT as well.

**How to apply:** When verifying a change to GitHub issue search, include a missing-type 422 on a fine-grained PAT. A public search can confirm the query and its results. Replaying an authenticated restriction requires either the original connection or a fixture that returns the same response.
