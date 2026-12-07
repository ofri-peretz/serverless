Ecosystem-wide terms: [Interlace GLOSSARY](https://github.com/ofri-peretz/interlace/blob/main/GLOSSARY.md). This file defines only terms local to serverless.

# Interlace Serverless

TypeScript-first plugins for the Serverless Framework v4+, each independently versioned under the `@interlace` npm scope.

## Language

**Lifecycle event**:
A named step of a Serverless Framework command, such as a package or deploy stage, that a plugin's hooks subscribe to.
_Avoid_: Phase, trigger

**Config builder**:
The `defineConfig()` and `defineFunction()` helpers in the devkit that type a `serverless.ts`.
_Avoid_: Config helper, DSL

**Legacy build plugin**:
A community esbuild, webpack or typescript plugin that Serverless v4's built-in build replaces.
_Avoid_: Old plugin, build plugin

**Community plugin**:
The existing npm plugin an Interlace plugin supersedes, such as `serverless-api-gateway-caching@1.11.0`.
_Avoid_: Upstream, competitor

**Doctor**:
The planned `npx @interlace/serverless-devkit doctor` scan that finds legacy plugins and cleanup risks in a service's config.
_Avoid_: Linter, audit

**Layer**:
A Lambda Layer artifact, built by the planned `build-layers` plugin and handled by devkit layer helpers.
_Avoid_: Bundle, dependency package

**Cleanup**:
A plugin removing the AWS resources it created, such as the API Gateway cache settings.
_Avoid_: Teardown, rollback

**Status**:
Whether a plugin in the README table is Available or Planned.
_Avoid_: Maturity, stage

**CommonJS entry**:
The required `require`-loadable output of every plugin, held by `commonjs-entry.lock.test.ts`.
_Avoid_: CJS build, dual output
