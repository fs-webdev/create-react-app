'use strict';

const loader = require('graphql-tag/loader');

module.exports = {
  // Jest 28+ needs { code }. The graphql-tag loader returns a string.
  process(src) {
    // The loader calls this.cacheable(). Jest gives no webpack loader context.
    return { code: loader.call({ cacheable() {} }, src) };
  },
};
