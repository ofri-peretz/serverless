// Lock: the weekly scorecard scores pass^3 per CI check, and a band holds it.
//
// `replz scorecard --ci` (replz 1.3.0, burgee#1936) reads the window's workflow runs through gh
// and scores, per workflow, the chance three runs in a row pass on code that passes. A check that
// needed re-runs to go green is a flaky instrument; `minPassK` in the band file fails the weekly
// run when pass^3 over all checks drops below it. Held: the score step passes `--ci` and the band
// file to `--ratchet`, gh can read the runs (GH_TOKEN and `actions: read`), and the band file
// carries a `minPassK` between 0 and 1. burgee and eslint run the same job.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const WORKFLOW = join(ROOT, '.github/workflows/verification-scorecard.yml');
const BANDS = join(ROOT, '.sdlc/bands/verification-scorecard.json');
// The workflow without its comments, so prose about --ci is not read as the flag.
const code = (): string =>
  readFileSync(WORKFLOW, 'utf8').replace(/^\s*#.*$/gm, '');

describe('the weekly scorecard scores pass^3 per CI check', () => {
  it('passes --ci and the band file', () => {
    expect(code()).toMatch(/replz@1 scorecard\b[^\n]* --ci\b/);
    expect(code()).toMatch(
      /replz@1 scorecard\b[^\n]* --ratchet \.sdlc\/bands\/verification-scorecard\.json/,
    );
  });

  it('lets gh read the workflow runs', () => {
    expect(code()).toContain('GH_TOKEN: ${{ github.token }}');
    expect(code(), 'fix: give the score job `actions: read`').toMatch(
      /^\s+actions: read$/m,
    );
  });

  it('holds pass^3 with a minPassK band', () => {
    const bands = JSON.parse(readFileSync(BANDS, 'utf8')) as {
      minPassK?: unknown;
    };
    expect(typeof bands.minPassK).toBe('number');
    expect(bands.minPassK).toBeGreaterThan(0);
    expect(bands.minPassK).toBeLessThanOrEqual(1);
  });
});
