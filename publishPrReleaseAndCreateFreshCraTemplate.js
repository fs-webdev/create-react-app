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
// already has one. jfrog curation blocks websocket-driver 0.7.5 (GHSA-v36f-rjg3-3v46), which comes
// in via webpack-dev-server 4 -> sockjs; apps carry the same override.
const websocketDriverOverride = { 'websocket-driver@<0.8.0': '^0.8.0' }
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const writeJson = (file, json) => fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`)

// Start from an empty directory, as the CLI's refusal used to guarantee: freshCraTemplateUpdate.sh
// commits and pushes this directory as fs-webdev/fresh-cra-template, so anything left from an
// earlier run (node_modules, lockfile, generated files, .git) would be scaffolded into it.
fs.rmSync(appDir, { recursive: true, force: true })
runExternalCommandSync('mkdir', ['-p', appDir])
const appPackageJsonPath = path.join(appDir, 'package.json')
writeJson(appPackageJsonPath, {
  name: 'fresh-cra-template',
  version: '0.1.0',
  private: true,
  overrides: websocketDriverOverride,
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

// init.js copies the template's template/package.json over the app's, dropping the override above,
// and then installs the template's dependencies. Add the override to the installed template's copy
// until a published @fs/cra-template carries it (fs-webdev/cra-template#81); after that this
// changes nothing.
const templatePackageJsonPath = path.join(appDir, 'node_modules', templateName, 'template', 'package.json')
const templatePackageJson = readJson(templatePackageJsonPath)
templatePackageJson.overrides = { ...websocketDriverOverride, ...templatePackageJson.overrides }
writeJson(templatePackageJsonPath, templatePackageJson)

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
