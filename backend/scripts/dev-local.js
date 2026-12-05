#!/usr/bin/env node
/**
 * Run the whole backend locally with NO external accounts: the real app.js on
 * an in-memory MongoDB, AUTH_BYPASS on (refused in production), and demo data
 * rich enough for every page of the website:
 *   - you ("Soham (local)"): about ten months of activity across four projects
 *     (year heatmap, streaks, hours of day, languages, failing builds), goals
 *     and notifications;
 *   - five friends with two months of activity;
 *   - groups: "CSE Squad" (private, password `squad`, you are admin), "Contest
 *     Week" (public), and two you have not joined, to discover.
 * Pair it with `npm run dev` in frontend/ and open http://localhost:5173.
 *
 *   node scripts/dev-local.js        (from backend/; avoid `npm run` on Windows,
 *                                     where stopping it can orphan the server)
 *   node scripts/dev-local.js --name "Pratik Jambhule" --email pratikjambhule24@gmail.com
 *                                    (a demo: the signed-in account shows that name
 *                                     and email; the data stays the same, and local)
 *
 * Data disappears when the process stops. Never point this at a real database.
 */
const path = require('path');
const BACKEND = path.join(__dirname, '..');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { seedDemo } = require('./demoData');


(async () => {
  const mongod = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'development',
    MONGO_URI: mongod.getUri('codetrackr-dev'),
    MONGO_TLS: 'false',
    JWT_SECRET: 'local-dev-secret',
    GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x',
    GOOGLE_CALLBACK_URL: 'http://localhost:5050/auth/google/callback',
    FRONTEND_URL: 'http://localhost:5173',
    AUTH_BYPASS: 'true',
  });
  const app = require(path.join(BACKEND, 'app.js'));
  const mongoose = require('mongoose');
  await mongoose.connection.asPromise();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  // AUTH_BYPASS signs the website in as the user with the most activity: you.
  const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : undefined; };
  const myName = arg('--name') || 'Soham (local)';
  const { buckets } = await seedDemo({ myName, myEmail: arg('--email'), linked: process.argv.includes('--linked') });

  // DEV_PORT lets this run next to `docker compose` (which holds 5050); pair it with
  // VITE_API_URL=http://localhost:<port> and Vite on 5174 (allowed by CORS).
  const port = Number(process.env.DEV_PORT) || 5050;
  app.listen(port, () => console.log(`DEV API on http://localhost:${port} (AUTH_BYPASS as "${myName}", in-memory DB, ${buckets} activity buckets)`));
})().catch((e) => { console.error(e); process.exit(1); });
