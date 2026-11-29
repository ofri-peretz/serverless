// Lock: every pull request runs `triggerlist protect` in CI, in observe mode.
//
// protect flags a PR that edits a gate file (the `gates` in .sdlc/checklist.yaml) together with
// the code those gates judge. Until this workflow it ran only in the pre-push hook
// (`npm run hook:triggerlist`), which a clone without hooks never runs and which leaves no record
// an enforce decision can be read from. Held: it runs on every PR push with no `paths` filter, it
// protects against the PR's base SHA (so the gate list is the base branch's), and it stays in
// observe mode with a `::warning` per flagged PR. burgee, eslint, interlace and blog run the same
// job.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const WORKFLOW = join(ROOT, '.github/workflows/triggerlist-protect.yml');
const text = (): string => readFileSync(WORKFLOW, 'utf8');
// The workflow without its comments, so prose about --enforce is not read as the flag.
const code = (): string => text().replace(/^\s*#.*$/gm, '');

describe('triggerlist protect runs on every pull request', () => {
  it('exists and runs on every PR push, with no paths filter', () => {
    expect(
      existsSync(WORKFLOW),
      `${WORKFLOW} is missing: protect runs only where hooks are installed`,
    ).toBe(true);
    expect(text()).toMatch(
      /^ {2}pull_request:\n {4}types: \[opened, synchronize, reopened\]\n/m,
    );
    expect(
      code(),
      'fix: drop the paths filter; a gate and its code can sit anywhere',
    ).not.toMatch(/^\s+paths(-ignore)?:/m);
  });

  it('protects against the base SHA read from the event', () => {
    expect(text()).toMatch(
      /BASE_SHA: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/,
    );
    expect(text()).toMatch(/triggerlist@\d+ protect "\$BASE_SHA"/);
  });

  it('stays in observe mode and leaves a warning to count', () => {
    expect(
      code(),
      'fix: moving protect to --enforce takes a decision first',
    ).not.toMatch(/--enforce/);
    expect(text()).toContain('::warning title=triggerlist protect::');
  });
});
