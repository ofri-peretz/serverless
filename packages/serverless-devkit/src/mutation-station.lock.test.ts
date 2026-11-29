// Lock: hookset's mutation station runs in the pre-push hook, on the lines a push changed.
//
// `hook:mutation` (scripts/hook-mutation.sh) runs oxmutate with `--since origin/main` in every
// package that has an oxmutate.config.json and a changed src/ file. Held: the script is declared,
// every package with tests has a config that leaves the tests themselves unmutated, the diff is
// read relative to the package (without it no changed line matches and 0 mutants run), and the
// lane stays in observe mode unless MUTATION_MODE=enforce.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const SCRIPT = join(ROOT, 'scripts/hook-mutation.sh');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};
const packagesWithTests = readdirSync(join(ROOT, 'packages')).filter((name) =>
  existsSync(join(ROOT, 'packages', name, 'vitest.config.ts')),
);

describe('the mutation station runs on the changed lines', () => {
  it('declares hook:mutation and depends on oxmutate', () => {
    expect(
      pkg.scripts['hook:mutation'],
      'fix: add "hook:mutation": "sh scripts/hook-mutation.sh"',
    ).toBe('sh scripts/hook-mutation.sh');
    expect(
      pkg.devDependencies.oxmutate,
      'fix: npm install -D oxmutate',
    ).toMatch(/^\^2\./);
    expect(existsSync(SCRIPT), `${SCRIPT} is missing`).toBe(true);
  });

  it.each(packagesWithTests)(
    '%s has an oxmutate config that mutates src and not its tests',
    (name) => {
      const file = join(ROOT, 'packages', name, 'oxmutate.config.json');
      expect(
        existsSync(file),
        `fix: add packages/${name}/oxmutate.config.json`,
      ).toBe(true);
      const config = JSON.parse(readFileSync(file, 'utf8')) as {
        mutate: string[];
      };
      expect(config.mutate).toContain('src/**/*.ts');
      expect(config.mutate).toContain('!src/**/*.test.ts');
    },
  );

  it('reads the diff relative to the package, mutates only changed lines, observes by default', () => {
    const code = readFileSync(SCRIPT, 'utf8').replace(/^\s*#.*$/gm, '');
    expect(code).toMatch(
      /GIT_CONFIG_KEY_0=diff\.relative GIT_CONFIG_VALUE_0=true/,
    );
    expect(code).toMatch(/oxmutate run --since "\$base"/);
    expect(code).toMatch(/mode=\$\{MUTATION_MODE:-observe\}/);
    expect(code).toMatch(/enforce\) brk="--break 100"/);
  });
});
