// Lock: no workflow pastes text an outsider writes (a PR title or body, a branch name, a commit
// message) into a script.
//
// GitHub expands `${{ }}` before the shell starts, so a PR titled `$(cmd)` ran `cmd` on the runner
// in lint-pr.yml. Such a value may appear only as the whole value of an env variable
// (`PR_TITLE: ${{ github.event.pull_request.title }}`), which the script then reads as "$PR_TITLE".
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const WORKFLOWS = join(ROOT, '.github/workflows');

const UNTRUSTED =
  /\$\{\{[^}]*github\.(head_ref|ref_name|event\.[^}\s]*\.(title|body|message|ref|label))\b/;
const ENV_VALUE = /^\s+[A-Z][A-Z0-9_]*: \$\{\{[^}]*\}\}$/;

const injections = (source: string): string[] =>
  source
    .split('\n')
    .filter((line) => UNTRUSTED.test(line) && !ENV_VALUE.test(line))
    .map((line) => line.trim());

describe('workflows treat outside text as data', () => {
  it('flags a title, body or branch name in a script, and allows it as an env value', () => {
    const title = '${{ github.event.pull_request.title }}';
    expect(injections(`        run: echo "${title}"`)).toHaveLength(1);
    expect(injections('  echo ${{ github.event.comment.body }}')).toHaveLength(
      1,
    );
    expect(injections('  git checkout ${{ github.head_ref }}')).toHaveLength(1);
    expect(injections(`          PR_TITLE: ${title}`)).toEqual([]);
  });

  it('no workflow has one', () => {
    const files = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f));
    expect(files).toContain('lint-pr.yml');
    const found = files.flatMap((file) =>
      injections(readFileSync(join(WORKFLOWS, file), 'utf8')).map(
        (line) => `${file}: ${line}`,
      ),
    );
    expect(
      found,
      'fix: pass the value through `env:` and read it as "$NAME" in the script',
    ).toEqual([]);
  });
});
