/**
 * Lock: pull requests restore the Turbo cache and never save it.
 *
 * A cache saved on a PR can only be read by that PR, but it counts against the
 * repo's 10 GB. Main's cache, saved by release.yml, is the one every PR can read.
 *
 * Proven by setting ci-pr.yml back to `actions/cache@`: this fails.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const cacheActions = (workflow: string) =>
  [
    ...readFileSync(join(ROOT, '.github/workflows', workflow), 'utf8').matchAll(
      /uses: (actions\/cache[^@\s]*)@/g,
    ),
  ].map((match) => match[1]);

it('a pull request only restores the Turbo cache', () => {
  expect(cacheActions('ci-pr.yml')).toEqual(['actions/cache/restore']);
});

it('main saves the Turbo cache that pull requests restore', () => {
  expect(cacheActions('release.yml')).toEqual(['actions/cache']);
});
