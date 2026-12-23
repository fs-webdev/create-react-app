'use strict'

const fs = require('fs')
const path = require('path')

const reactScriptPath = path.join(__dirname, 'packages/react-scripts')

const { alterPackageJsonFile, getCiPrereleaseVersion } = require(path.join(
  reactScriptPath,
  'scripts/utils/frontierInit'
))
const { runExternalCommandSync } = require(path.join(reactScriptPath, 'scripts/utils/osUtils'))

let originalVersion
let newVersion

alterPackageJsonFile(reactScriptPath, packageJson => {
  originalVersion = packageJson.version
  newVersion = getCiPrereleaseVersion(packageJson.version)
  console.log(`setting @fs/react-scripts version to "${newVersion}" temporarily to get published`)
  packageJson.version = newVersion
  return packageJson
})

runExternalCommandSync('npm', ['run', 'fs-publish', '--', '--allow-earlier-version'], { cwd: reactScriptPath })

alterPackageJsonFile(reactScriptPath, packageJson => {
  packageJson.version = originalVersion
  console.log(`setting @fs/react-scripts version back to "${originalVersion}"`)
  return packageJson
})

const tmpDir = `${process.env.HOME}/tmp`

const appDir = path.join(tmpDir, 'fresh-cra-template')

const templateName = '@fs/cra-template'

// Do what `npx create-react-app --scripts-version ... --template ...` does, except write `overrides`
// into package.json before the first install. The CLI installs react-scripts straight after writing
// a bare package.json, so there is no other point to add them, and it refuses a directory that
// already has one. jfrog curation blocks websocket-driver below 0.8.3 (GHSA-v36f-rjg3-3v46), which
// comes in via webpack-dev-server 4 -> sockjs. This override is what lets that first install pass.
// init.js later copies the template's template/package.json, which carries the same override, over
// this file, so the template's own overrides cover the installs after that.
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const writeJson = (file, json) => fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`)

// Start from an empty directory, as the CLI requires, so a rerun doesn't reuse an earlier scaffold.
fs.rmSync(appDir, { recursive: true, force: true })
fs.mkdirSync(appDir, { recursive: true })
const appPackageJsonPath = path.join(appDir, 'package.json')
writeJson(appPackageJsonPath, {
  name: 'fresh-cra-template',
  version: '0.1.0',
  private: true,
  overrides: { 'websocket-driver@<0.8.0': '^0.8.0' },
})
runExternalCommandSync(
  'npm',
  [
    'install',
    '--no-audit',
    '--save',
    '--save-exact',
    '--loglevel',
    'error',
    'react',
    'react-dom',
    `@fs/react-scripts@${newVersion}`,
    templateName,
  ],
  { cwd: appDir }
)

// The CLI then widens react and react-dom to caret ranges and hands off to react-scripts' init.js.
const appPackageJson = readJson(appPackageJsonPath)
for (const dep of ['react', 'react-dom']) {
  appPackageJson.dependencies[dep] = `^${appPackageJson.dependencies[dep]}`
}
writeJson(appPackageJsonPath, appPackageJson)

runExternalCommandSync(
  'node',
  [
    '-e',
    "require('@fs/react-scripts/scripts/init.js').apply(null, JSON.parse(process.argv[1]))",
    '--',
    JSON.stringify([appDir, 'fresh-cra-template', false, tmpDir, templateName]),
  ],
  { cwd: appDir }
)

// create-react-app does not fail when the template's dependency install fails: init.js logs
// "`npm install ...` failed" and returns, so the process still exits 0. That is deliberate
// upstream behavior — exiting non-zero makes create-react-app delete the app's package.json and
// node_modules — so assert here instead. Without this, the real failure surfaces two steps later
// as `react-scripts: not found`, which reads like a react-scripts packaging bug.
const scriptsBin = path.join(appDir, 'node_modules', '.bin', 'react-scripts')

if (!fs.existsSync(scriptsBin)) {
  console.error(`\nTemplate dependency install did not complete: ${scriptsBin} is missing.`)
  console.error(
    'Check the npm output above. A tarball blocked by jfrog curation shows up as `npm error code E403`,'
  )
  console.error('and is usually a transitive dependency of the template rather than of react-scripts.')
  process.exit(1)
}
