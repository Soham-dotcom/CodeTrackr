'use strict';

// The only demo target is the database inside this Compose project.
function checkAws(env) {
  if (env.MONGO_URI === 'mongodb://mongo:27017/codetrackr') {
    if (env.NODE_ENV !== 'development' || env.AUTH_BYPASS !== 'true') {
      throw new Error('Refusing to start an AWS production server on the demo database.');
    }
    return 'demo';
  }

  const required = {
    NODE_ENV: 'production',
    AUTH_BYPASS: 'false',
    MONGO_TLS: 'true',
    DISABLE_SCHEDULER: 'true',
  };
  for (const [key, value] of Object.entries(required)) {
    if (env[key] !== value) throw new Error(`AWS with Atlas requires ${key}=${value}`);
  }
  if (!/^mongodb\+srv:\/\/[^/]+\.mongodb\.net\/[^/?]+(?:\?.*)?$/i.test(env.MONGO_URI || '')) {
    throw new Error('Set MONGO_URI to an Atlas SRV URI including the database name.');
  }
  for (const key of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'JWT_SECRET']) {
    if (!env[key]?.trim() || env[key] === 'demo') throw new Error(`Missing production ${key}`);
  }
  return 'production';
}

if (require.main === module) {
  if (checkAws(process.env) === 'demo') require('./seed-local');
}

module.exports = { checkAws };
