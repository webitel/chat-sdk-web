# 10. Runtime dependencies stay external, types are bundled

Date: 2026-12-08

## Status

Accepted. Implemented in #84.

## Context

The SDK is published to npm for developers outside the team, who install it
without `@webitel/api-services`. Two things in the published package did not
match that:

- **Types.** `vite-plugin-dts` emitted one `.d.ts` per source file, and 18 of
  them imported `@webitel/api-services/gen/models` — the gateway models that
  `ThreadModel`, `MessageModel`, `UpdatesResult` and others alias. That package
  is a devDependency, so integrators got `Cannot find module` errors, or, with
  `skipLibCheck`, `any` in place of those types (`IThread` lost every field it
  takes from `ThreadModel`).
- **Runtime.** Vite lib mode bundles every import unless told otherwise.
  `axios`, `mitt`, `lodash-es` and `qs-esm` were compiled into
  `dist/index.js` (185 kB) while also listed in `dependencies`, so npm
  installed them next to the copies already inside the SDK.

`@webitel/api-services` itself cannot simply become a dependency: its
`exports` point at `.ts` sources (plain Node cannot load them, and a
consumer's `tsc` would type-check them with the consumer's settings), and it
brings `date-fns`, `zod` and other peers the SDK does not use.

## Decision

**What the consumer installs is imported, never bundled.** Every package in
`dependencies` and `peerDependencies` (and its subpaths) is external
(`build.rollupOptions.external`, derived from `package.json`, so a new
dependency is external without touching the config). Reasons:

- one copy in the app: the SDK and the app share `axios` / `lodash-es`, and
  the app's bundler tree-shakes them once;
- a fixed `axios` (security releases) reaches integrators through
  `npm update` or `overrides`, without an SDK release; a bundled copy stays
  frozen while `npm audit` reports the installed one;
- `instanceof` holds across the boundary: REST calls reject with the
  `AxiosError` of the app's own `axios`; with Vue, a second copy would break
  reactivity;
- the types (`AxiosInstance` from `'axios'`) describe the code that runs.

Dependency ranges are caret ranges (`axios: ^1.21.1`), so npm can dedupe the
SDK's `axios` with the app's instead of nesting a second exact version.

**`@webitel/api-services` is bundled, code and types.** It stays a
devDependency. The parts the SDK calls at runtime (transformers, case
converters, with `deepmerge` / `deep-copy`) are compiled into
`dist/index.js`. The models are inlined into one `dist/index.d.ts` by API
Extractor (`rollupTypes: true`, `bundledPackages: ['@webitel/api-services']`).
API Extractor cannot read the package's `.ts` sources ("Unable to follow
symbol for const"), so `tsconfig.build.json` maps
`@webitel/api-services/gen/models` to the prebuilt `.d.ts` the package ships
in `types/gen/_models`. The repo's own type check (`vue-tsc --noEmit`)
keeps reading the sources.

**The ESM build loads in plain Node.** `src` imports `lodash/<fn>`; the build
rewrites it to `lodash-es/<fn>.js`, because `lodash-es` has no `exports` map
and Node's ESM loader needs the extension.

## Consequences

- `dist` is `index.js` (68 kB, gzip 18 kB), its map and one `index.d.ts`; the
  tarball shrank from 296 kB to 123 kB.
- Integrators type-check against the SDK with `skipLibCheck: false` and
  without `@webitel/api-services`.
- A package added to `dependencies` is external automatically. A package
  the SDK should ship inside `dist` belongs in `devDependencies`.
- An api-services version that stops shipping `types/gen/_models` fails the
  declaration build; the mapping in `tsconfig.build.json` then needs a new
  target.
- A `<script>`-tag (UMD / IIFE) build, if ever needed, is a separate output
  with everything inlined; it does not change this one.
