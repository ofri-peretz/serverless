# Intent — `iam-roles-per-function: grade "drop-in" by the community plugin's own tests`

**Status:** draft · **Opened:** `2026-11-29` · **Owner:** `@ofri-peretz`

---

## What is wanted

`@interlace/serverless-iam-roles-per-function` passes the community plugin's own test suite
(`functionalone/serverless-iam-roles-per-function` v3.2.0), run unchanged against our build, and the
README's "drop-in replacement" line links to that run's result.

## Why now

The README calls the package "a drop-in replacement" (line 15) and has a "Drop-in compatibility"
section. The only evidence is our own tests: `git ls-tree -r --name-only origin/main
packages/serverless-iam-roles-per-function | grep test` lists four files, all written here. The
ecosystem principles require drop-in compatibility to be graded by the incumbent's own tests, so
the claim is currently unmeasured.

## Affected users and systems

Users switching from the community plugin; the package README; the npm page that repeats it.

## Constraints

- Config keys stay identical, including the `custom.serverless-iam-roles-per-function` alias.
- Run the incumbent's tests unmodified. A test we cannot pass is listed, not edited.
- No AWS account in CI: the run must work offline, as the incumbent's unit tests do.

## Success criteria

- One command runs the pinned community suite against our build and exits 0, or lists each
  failing test by name.
- The README's drop-in line links to the latest result.

## Open questions

- Does the v3.2.0 suite assume Serverless Framework v2 internals that v3/v4 removed?
