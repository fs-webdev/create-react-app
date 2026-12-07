'use strict';

const cssTransform = require('../cssTransform');
const fileTransform = require('../fileTransform');
const graphqlTransform = require('../graphqlTransform');

describe('cssTransform', () => {
  it('returns an empty module as { code }', () => {
    expect(cssTransform.process()).toEqual({ code: 'module.exports = {};' });
  });

  it('uses a fixed cache key', () => {
    expect(cssTransform.getCacheKey()).toBe('cssTransform');
  });
});

describe('fileTransform', () => {
  it('returns the file name for a non-svg asset', () => {
    expect(fileTransform.process('', '/app/src/logo.png')).toEqual({
      code: 'module.exports = "logo.png";',
    });
  });

  it('returns a default export and a named ReactComponent for an svg', () => {
    const { code } = fileTransform.process('', '/app/src/my-icon.svg');
    expect(code).toContain('default: "my-icon.svg"');
    expect(code).toContain('function SvgMyIcon(props, ref)');
  });
});

describe('graphqlTransform', () => {
  it('returns module code that exports the parsed document', () => {
    const { code } = graphqlTransform.process('query Q { a }');
    const fakeModule = { exports: {} };
    new Function('module', 'exports', 'require', code)(
      fakeModule,
      fakeModule.exports,
      require,
    );
    expect(fakeModule.exports.kind).toBe('Document');
    expect(fakeModule.exports.definitions[0].name.value).toBe('Q');
  });
});
