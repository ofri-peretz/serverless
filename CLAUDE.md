# CLAUDE.md

Map, conventions and tasks: [AGENTS.md](./AGENTS.md). Everything else is a check whose message
names the fix.

Domain terms, and the words to avoid, are in [GLOSSARY.md](./GLOSSARY.md); the shared ones are in
[Interlace's](https://github.com/ofri-peretz/interlace/blob/main/GLOSSARY.md). `/grill-with-docs` keeps it current.

- `npm run ci:local` runs the three checks CI runs separately: `ci:format` (prettier, which
  covers md/yml/json too), `ci:oxlint`, `ci:lint` (eslint).
