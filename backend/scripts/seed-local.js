#!/usr/bin/env node
/**
 * Seed a LOCAL MongoDB (the `mongo` container in docker-compose.yml, or the one on the AWS demo
 * server) with the full demo from scripts/demoData.js: ten months of activity, friends, groups,
 * linked accounts, the weekly board, a live hackathon, goals.
 *
 *   node scripts/seed-local.js            seeds only an empty database, so data you create
 *                                         survives restarts (docker compose runs this)
 *   SEED_RESET=true node scripts/seed-local.js
 *                                         wipes the database first and seeds a fresh demo, so
 *                                         the dates stay current (the AWS demo does this on
 *                                         every start)
 *   DEMO_NAME="Soham (demo)"              the name of the signed-in demo account
 *
 * Safety: refuses to run unless MONGO_URI points at a local host (mongo, localhost, 127.0.0.1),
 * so it can never write demo data into Atlas or wipe it.
 * Uses production dependencies only, because the Docker image has no dev deps.
 */
const mongoose = require('mongoose');
const { seedDemo } = require('./demoData');

const LOCAL_HOSTS = ['mongo', 'localhost', '127.0.0.1'];

(async () => {
  const uri = process.env.MONGO_URI || '';
  const host = (uri.match(/^mongodb:\/\/(?:[^@/]*@)?([^:/,]+)/) || [])[1];
  if (!host || !LOCAL_HOSTS.includes(host)) {
    console.error(`seed-local: refusing to seed "${host || 'unknown host'}" — only a local MongoDB is allowed.`);
    process.exit(1);
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 20000 });
  if (process.env.SEED_RESET === 'true') {
    await mongoose.connection.dropDatabase();
    console.log('seed-local: SEED_RESET=true, database wiped.');
  }
  // Load every model so its indexes exist before the demo goes in.
  for (const file of require('fs').readdirSync(require('path').join(__dirname, '..', 'models'))) {
    if (file.endsWith('.js')) require(`../models/${file}`);
  }
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));

  const User = mongoose.model('User');
  if (await User.estimatedDocumentCount() > 0) {
    console.log('seed-local: database already has users — leaving it as it is.');
    await mongoose.disconnect();
    return;
  }

  const { buckets } = await seedDemo({ myName: process.env.DEMO_NAME || 'Soham (local)', linked: true });
  console.log(`seed-local: added the demo (${buckets} activity buckets, groups, linked accounts, a live hackathon).`);
  await mongoose.disconnect();
})().catch((err) => { console.error('seed-local failed:', err.message); process.exit(1); });
