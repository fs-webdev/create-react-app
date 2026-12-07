'use strict';

const resolveJestEnvironment = require('../resolveJestEnvironment');

describe('resolveJestEnvironment', () => {
  it('resolves jest-environment-jsdom from react-scripts', () => {
    expect(resolveJestEnvironment('jest-environment-jsdom')).toBe(
      require.resolve('jest-environment-jsdom'),
    );
  });

  it('installs jest-environment-jsdom 30', () => {
    expect(require('jest-environment-jsdom/package.json').version).toMatch(
      /^30\./,
    );
  });

  it('resolves jest-environment-node through jest-config', () => {
    expect(resolveJestEnvironment('jest-environment-node')).toMatch(
      /[\\/]jest-environment-node[\\/].+\.js$/,
    );
  });
});
