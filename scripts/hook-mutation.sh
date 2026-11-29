#!/usr/bin/env sh
# The changed-lines mutation lane: hookset's mutation station (`hook:mutation`, pre-push).
#
# For each package with an oxmutate.config.json whose src/ changed since the base, oxmutate
# mutates only the changed lines and runs the package's own Vitest against each mutant. A
# surviving mutant is a changed line no test notices.
#
# Observe mode (the default) reports the survivors and exits 0. MUTATION_MODE=enforce fails the
# push on any survivor (`--break 100`). An oxmutate error fails in both modes.
#
#   MUTATION_BASE  what the diff is taken against (default origin/main, fetched first)
#   MUTATION_MODE  observe (default) or enforce
set -eu
# pre-push exports GIT_DIR (inside .git/worktrees/ from a worktree); a test's `git init` would
# inherit it. Git finds the repository from the working directory.
for name in $(env | sed -n 's/^\(GIT_[A-Z_]*\)=.*/\1/p'); do unset "$name"; done
cd "$(dirname "$0")/.."

base=${MUTATION_BASE:-origin/main}
mode=${MUTATION_MODE:-observe}
case "$mode" in
  observe) brk="" ;;
  enforce) brk="--break 100" ;;
  *) echo "hook:mutation: MUTATION_MODE is '$mode'. fix: set it to observe or enforce." >&2; exit 2 ;;
esac
if [ "$base" = origin/main ]; then git fetch --quiet origin main || true; fi
if ! git rev-parse --verify --quiet "$base" >/dev/null; then
  echo "hook:mutation: base '$base' does not resolve. fix: git fetch origin main, or set MUTATION_BASE." >&2
  exit 2
fi

# From the merge base to the working tree: the lines this branch changed, as `--since` reads them.
fork=$(git merge-base "$base" HEAD)
ran=0
for config in packages/*/oxmutate.config.json; do
  [ -f "$config" ] || continue
  dir=$(dirname "$config")
  changed=$(git diff --name-only "$fork" -- "$dir/src" | grep -v '\.test\.ts$' || true)
  [ -n "$changed" ] || continue
  ran=$((ran + 1))
  echo "hook:mutation: $dir, the lines changed since $base ($mode)"
  # `--since` reads `git diff` paths, which are relative to the repository; the project root is
  # the package, so without diff.relative no changed line matches a file and 0 mutants run.
  # shellcheck disable=SC2086
  (cd "$dir" && GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=diff.relative GIT_CONFIG_VALUE_0=true \
    npx --no oxmutate run --since "$base" $brk)
done
[ "$ran" -gt 0 ] || echo "hook:mutation: no package source changed since $base; nothing to mutate."
