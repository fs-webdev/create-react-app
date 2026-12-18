## 8.19.0

- Remove five polyfills from `@fs/react-scripts/polyfills` that supported browsers no longer need: `es.array.flat`, `es.array.flat-map`, `es.object.from-entries`, `es.promise.all-settled` and `es.promise.finally`
  - **No app change is needed.** `import '@fs/react-scripts/polyfills'` keeps working. `es.array.at`, `es.array.to-reversed`, `intersection-observer` and `resize-observer-polyfill` are still loaded
  - **Every browser has had these natively since 2019 or earlier.** The newest cutoff is `Promise.allSettled`, native since Chrome 76, Firefox 71 and Safari 13
  - **Traffic that still lacks them is about 0.003%.** In Dynatrace RUM for the 7 days to 2026-12-16, roughly 1 in 32,000 non-bounce real-user sessions lacked at least one of the five, and about 90% of those reported implausible user agents ("Samsung 7", "Opera 9 to 12")
  - **Those browsers already cannot run Frontier apps.** A `frontier-app-react` production build ships untranspiled optional chaining in its entry chunk, which needs Chrome 80, Firefox 74 or Safari 13.1, all newer than any browser missing these five
  - Saves about 2.5 KB gzip per app (8.0 KB raw). Measured by building a freshly scaffolded `@fs/cra-template` app with the old and the new list and summing all JavaScript in `build/static/js`
  - This is the first step of the ADR 014 (Polyfills) review. Adding the built-ins that are used but not polyfilled (`findLast`, `toSorted`, `Object.hasOwn`, Set methods) is a separate, later change

## 8.18.0

- Render the primary Grail tag values on `window.dtinfo`, next to `appName`, and stamp them onto every New RUM event as `event_properties.<tag>` (today `sid`, `environment` and `fsetgrp_id`)
  - The values are every `primary_tags.*` entry in the `DT_TAGS` that `@fs/startup` hands its forked workers, with the prefix dropped, so RUM events carry the same strings as the app's back-end records and nothing is derived here. The `primary_tags.*` keys are the ones that outlive the classic decommission; the plain duplicates in `DT_TAGS` are not read. A primary tag startup adds later reaches the page without a react-scripts release
  - react-scripts does not depend on `@fs/startup`. Released startup 4.4.0 sets `primary_tags.sid` and `primary_tags.environment`; `primary_tags.fsetgrp_id` needs startup 4.5.0, which is not released yet
  - Only tag names made of lowercase letters, digits and `_` are taken. Each key is set only when `DT_TAGS` carries it (nodemon dev sets no `DT_TAGS`), in the same unconditional block as `appName` (not behind `NODE_ENV` or the RUM flag). Values are JSON-encoded with `<` escaped, so no value can break the inline script
  - A New RUM (Grail) event modifier copies the set keys from `window.dtinfo` onto every event, including errors, requests and summaries, which metadata capture rules do not reach. It registers when the agent script finishes loading (or at once, if the agent already ran), without polling, reads `window.dtinfo` at event time, returns a new event object and falls back to the original event on any error. It is rendered only in production, where the agent partial is included, and not when no value is set
  - Per-frontend capture rules on the same keys remain a safety net for the first navigation, which can fire before the modifier registers
- Override `websocket-driver` to `^0.8.0` and `cross-spawn` to `^7.1.0`, whose older versions JFrog curation blocks at install, and apply the `websocket-driver` override to the app CI scaffolds

## 8.17.0

- Migrate to the Dynatrace New RUM Experience (RUM on Grail) and load the agent `async`
  - **Default:** `_complete.js` from the Dynatrace global CDN, loaded `async`, so pages no longer block rendering on the agent download (~181 KB gzipped with New RUM and Session Replay). It follows the tenant's agent version and configuration with no react-scripts release
  - **`enableManualPageDetection` and `window.dtinfo.appName` now work under async loading.** `layout.ejs` called them only if `window.dtrum` already existed, which silently skipped them once the agent loaded async. A new `dtWhenReady(which, fn)` helper runs them when the agent arrives
  - **Early-error buffer:** an inline listener catches errors thrown before the async agent installs its handlers and replays them through `dtrum.reportError`. Measured on int, capture at 250 ms rose from 2/10 to 6/10 and at 400 ms from 5/10 to 9/10; it cannot reach t=0. Emits nothing under `off`
  - **Removed the `frontier_snow_dynatraceNewRUM` flag.** It never controlled New RUM — that is the tenant's `enabledOnGrail` setting — and only toggled `async`
  - `frontier_snow_dynatraceRUM` has four states: `off` (kill switch), two SRI arms — `asyncCS-inline` (versioned tag + SRI, `sync`) and `asyncCS-script` (the same tag, `async`) — and a fail-open default for anything else, including a Split outage returning `control`
  - **Both SRI arms currently send no data to Grail** — 0 of 12 runs on int, against 4 of 6 for the default; sampling cannot explain it and the cause is unknown. Classic RUM keeps working on them, so nothing looks wrong from the page. Keep them limited to their test keys. Their values are baked in at publish time: Snow does not yet supply fresh ones through `locals.dynatrace` (pending in fs-webdev/snow#446)
  - **Removed all old-RUM code paths:** `edgeUrls`, the old `cdnUrls`, and the three `_inline_*.ejs` bootstrap files
  - Maintainer tooling and docs moved to `packages/react-scripts/tools/dynatrace/` and excluded from the published package. Published package: 119 files / 392 KB → 104 files / 254 KB. Rationale and known limits: `tools/dynatrace/DYNATRACE_RUM_MECHANISMS.md`

## 8.16.4

- Widen the `typescript` peer range from `^3.2.1 || ^4 || ^5` to `^3.2.1 || ^4 || ^5 || ^6` so consuming apps can take `typescript@6`
  - npm 7+ enforces peer ranges for optional peers that are actually present in the tree, so any repo upgrading to `typescript@^6` hit an `ERESOLVE` conflict on `npm install` — including plain-JavaScript repos that only pull TypeScript in for lint and type-check tooling. Teams were closing or excluding their Renovate TypeScript 6 PRs to work around it, which also silences future 6.x notifications
  - react-scripts touches TypeScript in three places — `verifyTypeScriptSetup.js`, `ForkTsCheckerWebpackPlugin` (via react-dev-utils), and `@babel/preset-typescript` for transpilation. TypeScript 6.x is the bridge release line that keeps the JavaScript-based compiler and its in-process compiler API, so all three behave as they do under 5.x
  - `^7` is deliberately excluded: TS 7 is the native (Go) compiler and does not expose the in-process JS compiler API that fork-ts-checker and `verifyTypeScriptSetup` depend on, so declaring it would trade today's up-front `ERESOLVE` for a runtime build failure. `^3.2.1 || ^4` is deliberately kept — narrowing a peer range is breaking for consumers still on older TS
  - Purely additive for existing consumers on TS 3/4/5. Note that this repo's own CI still runs `typescript: ^4.4.4`, so TS 6 is not exercised here; verified by smoke test in `fs-eng/data-dmconsole` at `typescript@6.0.3` (clean `npm install`, passing production build, passing tests)

## 8.16.3

- Migrate CI from Travis to GitHub Actions (`.github/workflows/ci.yml`); delete `.travis.yml`
  - CI prereleases are now labeled `X.Y.Z-prerelease.<github-run-number>` instead of `X.Y.Z-TravisPrerelease.<travis-build-number>`. `GITHUB_RUN_NUMBER` restarts at 1, but semver compares alphanumeric prerelease identifiers in ASCII order and `'T'` (84) < `'p'` (112), so `8.17.0-prerelease.1` still sorts above `8.17.0-TravisPrerelease.2311` and the `next` dist-tag does not move backwards
  - `frontierInit.js` now reads `GITHUB_REPOSITORY` / `GITHUB_RUN_NUMBER` instead of `TRAVIS_REPO_SLUG` / `TRAVIS_BUILD_NUMBER`. `getTravisPrereleaseVersion` is renamed to `getCiPrereleaseVersion`, with the old name kept as a deprecated alias for one release since this module is a public export
  - Artifactory auth now comes from `actions/setup-node`'s `registry-url` rather than three hand-written `.npmrc` files. `scope` is deliberately omitted so a bare `registry=` line is written and *all* packages keep resolving through the jfrog virtual registry, preserving curation enforcement
  - `init.js` no longer git-inits or git-commits the scaffolded app when running in this repo's own CI. The runner has no git identity, so the commit failed and `init.js` then deleted the `.git` directory it had just created — noise in the log for no result. Gated on the new `isFrontierCi()` helper, so behavior is unchanged for anyone actually running `create-react-app`
  - Also removes upstream Facebook CI config that had been dead since the fork: `azure-pipelines.yml`, `azure-pipelines-test-job.yml`, `.github/workflows/integration.yml`, and the Azure build badge in `README.md` (all keyed to a `main` branch this fork does not have)

## 8.16.2

- Bump `resolve-url-loader` from `^4.0.0` to `^5.0.0` to drop the transitive `postcss@7.0.39`, which Artifactory's security policy now blocks (403 Forbidden), breaking `npm install` on every consuming app's build
  - `postcss@7.0.39` is the last 7.x release and the relevant ReDoS advisory was only patched in postcss 8.4.31+, so there is no allowed 7.x fallback; `resolve-url-loader` v5 uses postcss 8, removing postcss 7 entirely
  - The webpack config passes only `sourceMap` and `root` to the loader, both still supported in v5 (v5 dropped only the deprecated `engine`/`keepQuery`/`absolute`/`attempts` options); v5 also drops Node < 12 support, which is a non-issue for current apps

## 8.16.1

- Convert layout.ejs includes from the removed EJS preprocessor syntax (`<% include x %>`) to the function form (`<%- include('x') %>`) ahead of the company-wide EJS 3 upgrade
  - The function form renders identically on the current EJS 2 stack, so this is backward compatible and ships before @fs/snow adopts @fs/ejs-mate 3.x
  - EJS 3 treats the old preprocessor syntax as a SyntaxError, so apps must pick up this layout before the snow-side upgrade

## 8.16.0

- Enable Jest CLI argument passing through test wrapper scripts (fr-test and conditional-test)
  - Developers can now pass Jest flags directly: `npm test -- --maxWorkers=2`
  - Support for test filtering: `npm test -- --testNamePattern="login"`
  - Support for file/directory paths: `npm test -- src/features/`
  - Fixed argument forwarding in conditional-test to support all Jest CLI options
  - Switched from string interpolation to array-based spawn.sync for safer argument handling

## 8.15.9

- Move nocookies warning to Shadow DOM to prevent WebDriver detection

## 8.15.8

- Default TSC_COMPILE_ON_ERROR to true in the dev server so TypeScript errors are non-blocking during local development

## 8.15.7

- Fix coalesceLocales not traversing from `.js` files into `.tsx` files, causing translations from packages only reachable through `.tsx` imports to be silently missing from the coalesced output
- Update `dependency-tree` from `^10.0.9` to `^11.4.0`

## 8.15.6

- Exempting assets from having language query params from the app path before building the manifest.json in the layout template and putting the lang in the appropriate place for the url.

## 8.15.5

- More logging during create-react-app init script
- add dependency on body-parser used in setupProxy.js file
  - using the exact same semver range as used in @fs/snow. Not sure why snow is tilde pinned

## 8.15.4

- Fix fr-test to fail immediately when acceptance tests fail (consistent with Cypress and Jest behavior)

## 8.15.3

- Enhance conditional-test to ignore file exclusions when files are in the target folder

## 8.15.2

- Adjust fr-test to only run conditional-test while in GHA

## 8.15.1

- Fix a syntax issue in conditional-test

## 8.15.0

- Add conditional-test script to fr-test for enhanced QA testing

## 8.14.4

- Adjust body-parser in proxy to work in all known cases

## 8.14.3

- Add translations for cookie and javascript warnings

## 8.14.2

- Fix issue where body-parser was hanging up on streamed requests that were proxied

## 8.14.1

- Add body-parser to proxy to support auth-middleware v3

## 8.14.0

- Update to Node 24 and npm 11

## 8.13.0

- Add Array.toReversed polyfill for apps to have

## 8.12.2

- Update @fs/auth-middleware to ^3.12.1 to get storybook fixes.

## 8.12.1

- Regress @fs/auth-middleware to ^2.0.1 until Storybook fixes are implemented.

## 8.12.0

- Update @fs/auth-middleware to ^3.12.0

## 8.11.0

- Add no cookies and no javascript warnings to react-scripts

## 8.10.12

- Update simple-webpack-config to handle `process` from mjs files

## 8.10.11

- Pass `flagAttributes` from Snow to SERVER_DATA for use in zion-config

## 8.10.10

- Apply head tag fix from 8.10.9 to dev mode as well as prod mode

## 8.10.9

- Add flag to ensure no double head tag inserted in template (https://icseng.atlassian.net/browse/ACCESSIBLE-88)

## 8.10.8

- Add support for .avif files in simple-webpack-config

## 8.10.7

- Rename released proposal plugins to transform plugins
- Update babel-preset-frontier to latest with transform renames
- Update to Node 20

## 8.10.6

- Add optional override to "title" in layout.ejs

## 8.10.5

- Add intelligence to `layout.ejs` to use the correct icon for PWAs saved to homescreen.
- Update package.json to use `prepublishOnly` to run modernizr on layout.
- Update `README-FRONTIER.md` to reflect the correct steps for testing local changes to `react-scripts`.

## 8.10.4

- Add @emotion/babel-plugin for cypress tests in apps

## 8.10.2

- Support TypeScript Cypress tests in a TypeScript app

## 8.10.1

- Add support for emotion in cypress component tests

## 8.10.0

- Check coverage for combined cypress and jest tests
- Show text and text-summary for combined cypress and jest tests and in color

## 8.9.1

- Add colors for fr-test's jest tests

## 8.9.0

- Add options for injecting scripts and styles (for hf-inj-react)

## 8.8.3

- Add photos/apiHelper endpoint to proxy list

## 8.8.2

- Lots of stuff with isLoggedIn and session/user stuff. Ask Nick if you have questions

## 8.8.1

- Wrap the index-revision-replace code in a try/catch. Log the error message in the catch, but DON'T throw the error.
  - By not throwing the error in the plugin, the already existing error logging will log the underlying issues as expected
- add, (and commented out) a tap into afterCompile hook to check if errors exist. If so, then log those full error objects

## 8.8.0

- Removed some proxies that are no longer needed, and scoped some others tighter to not conflict with localhost URLs
- Update proxy tool with a pathFilter that looks for lang code in url

## 8.7.11

- Feature detection for private class fields was erroring out before running the check, now it will be within `eval` so it will run even if the browser doesn't support it.

## 8.7.10

- Have jest configuration use browser-resolve for requires in splitio packages. Only affects jest tests, nothing else.

## 8.7.9

- Add additional check for unsupported browser banner to avoid errors

## 8.7.8

- Fix unsupported browser banner logic to avoid errors

## 8.7.7

- Add in feature detection and unsupported browser banner. Based on the frontier_snow_unsupportedBrowser flag. Uses the unsupportedBrowserHeaderText value from snow.

## 8.7.6

- Adding the Array.at polyfill for older browsers

## 8.7.4

- Adding isLoggedIn to SERVER_DATA so that we can tell the difference between a logged in session vs an anonymous session.

## 8.7.0

- Provide a simpleCoalesceLocales and simple-webpack.config.js files for use by cypress in apps. This speeds things up compared to using the
  regular versions of those files.

## 8.6.0

- Add some logic in webpack.config.js to look for CRA_MAGIC_ZION_UI_VERSION and CRA_MAGIC_REACT_SCRIPTS_VERSION and calculate
  those versions based on the info in their respective package.json files, and send that info to DefinePlugin, which will
  inject the values directly into any code that has that variable name (which will be in @fs/zion-config)

## 8.5.5

- Fix proxy to work with Russian test user

## 8.5.4

- Fix coalesceLocales to handle Windows/WSL paths correctly

## 8.5.3

- Fix coalesceLocales to handle undefined paths better

## 8.5.2

- Ignore eslint warnings during the `build` script

## 8.5.1

- Updated coalesce-locale script to handle if a zion dep is only nested, and not flattened to node_modules/@fs/
- Updated the dependency-tree package to v10, which seems to have sped up the traversal quite a bit

## 8.5.0

- Add a check in the `test` script, if CI is set, then add `--coverage` for jest automatically

## 8.4.0

- Add some configuration to bust cache for cypress component tests

## 8.3.3

- update the peerDependency of typescript to include ^5

## 8.3.2

- Make @fs/eslint-config-frontier-react a peer dependency so that it is the same version as the app uses.

## 8.3.0

- Adding a check in layout.ejs concerning manifestJsonExists.
  This will come from snow's res-locals middleware, which will look for the existence of the public/manifest.json file

## 8.2.0

- adding `foundryUrls` as links into head of layout.ejs file
  `foundryUrls` array is defined in snow's res.locals.js middleware based on the simpleLocale chosen by user

## 8.1.2

- add `window.dtinfo` with `appName` for Dynatrace integration

## 8.1.1

- disable new `runtimeErrors` property in webpack-dev-server
  - this causes constant errors with ResizeObserver
  - requires webpack-dev-server 4.13.0

## 8.1.0

- adding `dir` property to html element in layout.ejs
  - `dir` is set with `languageDir` defined in snow's res-locals.js middleware

## 8.0.2

- allow fullySpecified: false for mjs files
  - Brought about because of this issue we had with @react-spring.
  - https://github.com/pmndrs/react-spring/issues/2097
  - https://github.com/pmndrs/react-spring/issues/2097#issuecomment-1443347565
  - It looks like @react-spring may be attempting to change their usage to not necesitate the fullySpecified: false
  - we should look at removing this in the near-ish future

## 8.0.1

- Sync with v7 latest commits, restoring/updating Dynatrace RUM

## 8.0.0

- Bumping deps and releasing 8.0.0

## 7.0.9

- Update dynatrace RUM snippets to support multiple environments

## 7.0.8

- Add dynatrace RUM snippet behind feature flag

## 8.0.0-rc.3

- CRA 5 changed the default behavior so both prod and dev builds go to the `build` dir, which breaks our Snow middleware, so restoring the CRA 4 behavior that prod goes to `build` and dev goes to `dist`. We may revisit this later

## 8.0.0-rc.2

- splitChunks was messing with output filename on development environment. Changing to use [file] instead of hardcoded filename

## 8.0.0-rc.1

- Removing console.logs

## 8.0.0-alpha.6

- Tweaking/removing/adding a few deps

## 8.0.0-alpha.0

- Merged upstream master from facebook 5.0.1
- Making dependencies npm 8 compatible

## 7.0.4-alpha.0

- Bumped eslint-config-frontier-react dependency

## 7.0.4

- Don't run the IndexRevisionReplace webpack plugin if we are running storybook

## 7.0.3

- Add debounce of 250 to the coalesce-locales watch function (same as zion does it)

## 7.0.2

- Tweaked coalesce-locale watch to use process.exit() on SIGINT to actually kill the process. Otherwise Ctrl-c left zombie processes of storybook

## 7.0.1

- Fixed the jest config moduleNameMapper to resolve /coalesced-locales correctly

## 7.0.0

- Add the coalesce-locales functionality

## 6.4.0-beta.0

- Utilize a different intersection-observer polyfill

## 6.3.0

- The changes from 6.3.0-alpha.0
- Telling the mini-css-extract-plugin to remove order warnings
  - https://webpack.js.org/plugins/mini-css-extract-plugin/#remove-order-warnings

## 6.3.0-alpha.0

- Adding an envvar to read maxSize for chunks in webpack
- 16 bit hashes in names to decrease chance of collision

## 6.2.0

Added support for .gql files
Hard pin react-error-overlay to 6.0.9 to fix this issue: https://github.com/facebook/create-react-app/issues/11773

## 6.1.0

Added polyfills for IntersectionObserver and ResizeObserver

## 6.0.0-charlie.8

CodeCoverage ignore the service-worker and serviceWorkerRegistration files

## 6.0.0-charlie.7

Remove "offline.html" from the additionalManifestEntries since we figured out how to precache the
landing page in cra-template/service-worker.js

## 6.0.0-charlie.6

Updated InjectManifest to exclude \_index.html in the injecting (like for precache part of service-worker)

## 6.0.0-charlie.5

Fixed the pathing to manifest.json so it doesn't just point to familysearch.org/manifest.json.
Prepend appPath to /manifest.json now.

## 6.0.0-charlie.4

Put manifest link in head in the layout.ejs file

## 6.0.0-charlie.2

Updated the proxies.js file to have "/service/" so the proxy won't intercept service-worker urls

## 6.0.0-charlie.1

Merged upstream master to get cra v4 changes.

### Divergences from upstream master

- we put resetMocks back to false in createJestConfig
- we hard code eslint failOnError to false in webpack.config.js

## 1.4.4

#### :rocket: New Feature

- eslint-config-frontier is setup and being used in the template for new react apps

## 1.4.3

#### :bug: Bug Fix

- Explicitly stating the version of webpack to use cause create-react-app expects a certain version

## 1.4.1

- Fixed the scoped name for react-scripts to @fs/react-scripts

## 1.4.0

#### :rocket: New Feature

- Incorporated Styleguidist by default into the app template

#### :bug: Bug Fix

- Fixed a bug in the frontierInit.js file dealing with package.json not having the correct dependencies after an npm install

## 1.1.0

#### :rocket: New Feature

- published to `@familysearch/react-scripts`

#### :star2: Enhancement

- Update to create-react-app@2.1.2

## 1.0.0

Forked Create React App@2.1.0

#### :rocket: New Feature

- webpack-wci18n support
- Got travis to automatically make the tar file and upload it to the github release when a new tag is made (and pushed)
- Added a way to get User Input if they want their react app to have support for Polymer or Redux
- Added new jest configuration option `transformIgnorePatterns`

#### :star2: Enhancement

- Changed the React Template to say "Frontier" instead of "React" in the App.js template

#### :memo: Documentation

- Added a README-FRONTIER.md and a CHANGELOG-FRONTIER.md
