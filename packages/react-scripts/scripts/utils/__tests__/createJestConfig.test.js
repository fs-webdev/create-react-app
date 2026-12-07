'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const mockAppDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cjc-'));
const mockAppPackageJson = path.join(mockAppDir, 'package.json');

jest.mock('../../../config/paths', () => ({
  testsSetup: '/does-not-exist/src/setupTests.js',
  appPackageJson: mockAppPackageJson,
  moduleFileExtensions: ['js', 'mjs', 'jsx', 'json'],
}));
jest.mock('../../../config/modules', () => ({}));

const resolve = relativePath => `/rs/${relativePath}`;

const createConfig = jestOverrides => {
  fs.writeFileSync(mockAppPackageJson, JSON.stringify({ jest: jestOverrides }));
  jest.resetModules(); // require caches package.json. A reset makes each call read the new file.
  return require('../createJestConfig')(resolve, mockAppDir, false);
};

afterEach(() => jest.restoreAllMocks());
afterAll(() => fs.rmSync(mockAppDir, { recursive: true, force: true }));

describe('createJestConfig', () => {
  it('uses the local graphql transform', () => {
    expect(createConfig({}).transform['\\.(gql|graphql)$']).toBe(
      '/rs/config/jest/graphqlTransform.js',
    );
  });

  it('uses the jsdom environment by default', () => {
    expect(createConfig({}).testEnvironment).toBe('jsdom');
  });

  it('accepts sandboxInjectedGlobals as an override', () => {
    expect(
      createConfig({ sandboxInjectedGlobals: ['Math'] }).sandboxInjectedGlobals,
    ).toEqual(['Math']);
  });

  it.each([
    ['testTimeout', 1], // never supported
    ['extraGlobals', ['Math']], // removed in Jest 30
  ])('exits when the %s override is not supported', (key, value) => {
    const exit = jest.spyOn(process, 'exit').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    createConfig({ [key]: value });
    expect(exit).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining(key));
  });
});
