// @remove-file-on-eject
'use strict';

const path = require('path');
const resolve = require('resolve');

// This is a very dirty workaround for https://github.com/facebook/jest/issues/5913.
// We're trying to resolve the environment ourselves because Jest does it incorrectly.
// TODO: remove this as soon as it's fixed in Jest.
module.exports = function resolveJestEnvironment(name) {
  // Since Jest 28, jest-config does not depend on jest-environment-jsdom. react-scripts does.
  if (name === 'jest-environment-jsdom') {
    return resolve.sync(name, { basedir: __dirname });
  }
  const jestDir = path.dirname(
    resolve.sync('jest', {
      basedir: __dirname,
    }),
  );
  const jestCLIDir = path.dirname(
    resolve.sync('jest-cli', {
      basedir: jestDir,
    }),
  );
  const jestConfigDir = path.dirname(
    resolve.sync('jest-config', {
      basedir: jestCLIDir,
    }),
  );
  return resolve.sync(name, { basedir: jestConfigDir });
};
