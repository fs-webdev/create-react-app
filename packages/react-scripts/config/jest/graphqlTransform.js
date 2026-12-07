'use strict';

// jest-transform-graphql returns a string, which Jest 28+ rejects.
const loader = require('graphql-tag/loader');

module.exports = {
  process(src) {
    // graphql-tag/loader calls this.cacheable()
    return { code: loader.call({ cacheable() {} }, src) };
  },
};
