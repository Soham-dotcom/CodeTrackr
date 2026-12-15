'use strict';

const assert = require('node:assert/strict');
const { checkAws } = require('../scripts/check-aws');

const local = 'mongodb://mongo:27017/codetrackr';
const live = {
  MONGO_URI: 'mongodb+srv://cluster.mongodb.net/sample?retryWrites=true',
  MONGO_TLS: 'true', NODE_ENV: 'production', AUTH_BYPASS: 'false', DISABLE_SCHEDULER: 'true',
  GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', JWT_SECRET: 'test',
};
assert.equal(checkAws({ MONGO_URI: local, NODE_ENV: 'development', AUTH_BYPASS: 'true' }), 'demo');
assert.equal(checkAws(live), 'production');
for (const invalid of [
  { MONGO_URI: local }, { MONGO_URI: 'mongodb+srv://cluster.mongodb.net/' },
  { NODE_ENV: 'development' }, { AUTH_BYPASS: 'true' }, { MONGO_TLS: 'false' },
  { DISABLE_SCHEDULER: 'false' }, { GOOGLE_CLIENT_SECRET: 'demo' },
  { GOOGLE_CLIENT_ID: '' }, { JWT_SECRET: undefined },
]) {
  assert.throws(() => checkAws({ ...live, ...invalid }));
}
console.log('AWS configuration checks passed');
