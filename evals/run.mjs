#!/usr/bin/env node
// Stage 4 eval + Stage 6 control band for serverless: measures packages with name, main, exports and a README, fails when a violation
// appears or the count drops below the baseline in .sdlc/bands/control-bands.json.
//   node evals/run.mjs                 # exit 1 on a violation or a breached band
//   node evals/run.mjs --write-intent  # also write the breach as a Stage 1 intent
//   node evals/run.mjs --root <dir>    # measure another tree (how the check is proven to fail)
import {
  writeFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  existsSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

export async function measure(root) {
  const violations = [];
  const dir = join(root, 'packages');
  let n = 0;
  for (const d of readdirSync(dir)) {
    let p;
    try {
      p = JSON.parse(readFileSync(join(dir, d, 'package.json'), 'utf8'));
    } catch {
      continue;
    }
    if (
      p.name &&
      p.main &&
      p.exports &&
      existsSync(join(dir, d, 'README.md'))
    ) {
      n++;
    } else {
      violations.push(`packages/${d}: needs name, main, exports and README.md`);
    }
  }
  return { values: { 'packages-publishable': n }, violations };
}

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i < 0 ? null : (process.argv[i + 1] ?? true);
};
const root = resolve(arg('--root') ?? '.');
const { values, violations } = await measure(root);
const bands = JSON.parse(
  readFileSync(
    new URL('../.sdlc/bands/control-bands.json', import.meta.url),
    'utf8',
  ),
).bands;
const breached = bands.filter((b) =>
  b.worse === 'lower' ? values[b.id] < b.baseline : values[b.id] > b.baseline,
);
for (const b of bands)
  process.stdout.write(
    `${breached.includes(b) ? 'BREACH' : 'ok    '} ${b.id}: ${values[b.id]} (baseline ${b.baseline}, worse when ${b.worse})\n`,
  );
for (const v of violations.slice(0, 20)) process.stdout.write(`FAIL   ${v}\n`);
if (violations.length > 20)
  process.stdout.write(`FAIL   …and ${violations.length - 20} more\n`);
if (breached.length && arg('--write-intent')) {
  const stamp = new Date().toISOString().slice(0, 10),
    b = breached[0];
  mkdirSync('.sdlc/intents', { recursive: true });
  writeFileSync(
    `.sdlc/intents/${stamp}-band-${b.id}.md`,
    `# Intent: restore the ${b.id} band\n\nStage 6 found ${b.id} = ${values[b.id]}, baseline ${b.baseline} (worse when ${b.worse}).\n\nDiagnose the regression; do not lower the baseline to make the breach go away.\n`,
  );
}
process.exit(breached.length || violations.length ? 1 : 0);
