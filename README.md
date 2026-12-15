# CodeTrackr

[![CI](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/ci.yml)
[![Security](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/security.yml)
[![CodeQL](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/codeql.yml)
[![Deploy to AWS](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/aws-deploy.yml/badge.svg?branch=main)](https://github.com/Soham-dotcom/CodeTrackr/actions/workflows/aws-deploy.yml)

**See where your coding time goes.** CodeTrackr turns activity in VS Code into a personal dashboard, weekly group competitions and hackathon boards. Link a competitive programming profile to compare time spent practising with problems solved and contest results.

[Open the AWS app](https://3-110-103-36.sslip.io/) · [Install the VS Code extension](https://marketplace.visualstudio.com/items?itemName=CodeTrackr-ext.codetrackr-vscode) · [Watch the one-minute demo](https://3-110-103-36.sslip.io/#demo) · [User guide](https://3-110-103-36.sslip.io/guide) · [Privacy](https://3-110-103-36.sslip.io/privacy)

![CodeTrackr dashboard showing coding activity, weekly progress and goals](.github/assets/dashboard.png)

[Start tracking](#start-tracking) · [Features](#features) · [Architecture](#architecture) · [Benchmarks](#local-benchmarks) · [Local setup](#local-development) · [Tests](#tests-and-builds) · [Deployment](#deployment) · [Security](#privacy-and-security)

## Start tracking

1. [Sign in with Google](https://3-110-103-36.sslip.io/login) and install **CodeTrackr** from the VS Code Marketplace.
2. To use the AWS API directly, set **CodeTrackr › Api Base** in VS Code settings to `https://3-110-103-36.sslip.io` before signing in. The published extension defaults to the team's Render API.
3. Open the command palette with **Ctrl+Shift+P** or **Cmd+Shift+P**. Run **CodeTrackr: Sign In**, check the device code and approve the connection in your browser.
4. Work in a project, then run **CodeTrackr: Flush Now** to send the current activity. Open the [dashboard](https://3-110-103-36.sslip.io/dashboard) to see the result.

Use **CodeTrackr: Stop Tracking** to pause collection. **Show Connection Info** and **Show Event Logs** help diagnose missing uploads. Each device can be revoked separately.

## Features

| Area | What you can do |
| --- | --- |
| Dashboard | Review writing, reading and running time by day, language, project and file. Explore streaks, the activity heatmap and build failures. |
| Work sessions | Confirm or correct a session's category, or select it in VS Code. Compare problem-solving, project work and learning or setup time. |
| Goals and insights | Set a target and deadline. Review progress, reminders, peak hours and focus patterns. Rules wait for sufficient data before showing an insight. |
| Practice | Link LeetCode and Codeforces accounts. Explore topic coverage, difficulty, acceptance rates, contests and rating history. |
| Groups and leaderboards | Compare all-time, 7-day and 30-day coding time. Run weekly problem-solving competitions for verified accounts, manage roles and share expiring invites. |
| Hackathons | Set an event window, team size and editor policy. Compare public GitHub pushes with tracked time during the event. The board measures participation. |

<details>
<summary>See the group board and landing page</summary>

![Group competition standings and progress](.github/assets/group-board.png)

![CodeTrackr landing page](.github/assets/landing.png)

</details>

### Rating outlook

The practice page estimates a 12-week Codeforces rating range. Three gradient-boosting models estimate the 10th, 50th and 90th percentiles of rating change. The exported trees run in Node.js.

On **7,474 held-out Codeforces users**, the range covered **79.8%** of observed outcomes. This evaluation used historical Codeforces data. Performance on CodeTrackr users has not been measured. The separate work-type classifier trained on synthetic examples is disabled by default. See the [training notes and evaluation](ml/README.md).

## Architecture

```mermaid
flowchart LR
    VS["VS Code extension"] --> Q["Persistent upload queue"]
    Q -->|AWS API setting| C["Caddy · HTTPS"]
    B["Browser"] --> C
    C --> Web["React website"]
    C -->|/api and /auth| API["Express API on EC2"]
    API <-->|OAuth| Google["Google"]
    API --> DB[("MongoDB Atlas")]
    P["Prometheus"] -->|Private metrics| API
    G["Grafana"] --> P
    V["Vercel website"] --> R["Render API"]
    Q -->|Default API setting| R
    Jobs["Team GitHub Actions"] -->|Scheduled requests| R
    R --> DB
```

| Component | Implementation | Source |
| --- | --- | --- |
| Editor integration | TypeScript, VS Code API, esbuild, SecretStorage | [extension/src](extension/src) |
| Website | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS | [frontend/src](frontend/src) |
| API | Node.js, Express 5, Passport, JWT cookies, Mongoose 9 | [backend/app.js](backend/app.js) |
| Data and analytics | MongoDB Atlas, atomic counters, activity buckets, daily summaries, per-user totals | [Models](backend/models) · [Services](backend/services) |
| Operations | EC2, Docker Compose, Caddy, Prometheus, Grafana, GitHub Actions | [AWS stack](deploy/aws) · [Workflows](.github/workflows) |

### From an editor action to the leaderboard

1. The [time engine](extension/src/heartbeat.ts) combines editor activity, window focus and program execution. The [outbox](extension/src/outbox.ts) saves pending uploads across restarts. Its defaults cap the queue at 500 entries and discard uploads older than 23.5 hours.
2. The extension sends a device credential and an upload identifier to [`POST /api/extension/track`](backend/routes/extension.js). Retrying the same identifier prevents a dropped response from giving the user credit twice.
3. The API limits time using focus and execution signals, then [reserves seconds atomically](backend/services/ingestCredit.js). A user can receive at most 600 seconds in a ten-minute window across all projects and devices.
4. The API combines activity by user, project, language and time window. The all-time leaderboard reads stored per-user totals, avoiding a scan of the full activity collection.

For example, if 540 seconds have already been credited in a window, a new upload reporting 120 eligible seconds can add at most 60. Retrying that upload adds zero.

## Local benchmarks

These are recorded local comparisons on Windows with 12 logical cores. They measure the implementation under controlled workloads. Live AWS response times depend on the network, database and server load.

| Workload | Baseline | Optimized | Evidence |
| --- | ---: | ---: | --- |
| All-time leaderboard, median response time | 6,720 ms | **62 ms** | [1M activity rows, 1,000 users, 10 connections](backend/bench/leaderboard-2026-10-03-1000000.json) |
| Documents stored for 2,400 uploads | 2,400 | **492** | [Two-minute upload cadence](backend/bench/ingest-2026-10-03.json) |

To reproduce after installing dependencies, run `node backend/bench/leaderboard.bench.js` and `node backend/bench/ingest.bench.js`. The benchmarks start temporary databases. The million-row benchmark can take several minutes.

## Local development

### Option A · Docker Compose

Install Docker with Compose, then run these commands from a terminal.

```sh
git clone https://github.com/Soham-dotcom/CodeTrackr.git
cd CodeTrackr
docker compose up --build
```

Open [localhost:5173](http://localhost:5173). The [local stack](docker-compose.yml) creates sample activity and signs you in as a demo user. It requires no Atlas or Google credentials. The API listens on port 5050 and MongoDB is available on host port 27018. Run `docker compose down` to stop the stack and keep its database volume.

### Option B · Node.js

Use Node.js 24 with npm. In a fresh clone, run `npm run setup` once at the repository root. It installs the locked dependencies for the API, website and extension.

| Terminal | Command | Result |
| --- | --- | --- |
| 1 | `npm run dev:local` | Express on port 5050 with a temporary demo database |
| 2 | `npm --prefix frontend run dev` | Vite on port 5173 |

The first run may download a MongoDB binary. The temporary database disappears when the backend stops. Run only one local stack at a time.

### Use your own database and Google client

Copy [backend/.env.example](backend/.env.example) to `backend/.env`. Use an isolated development database and register the exact callback below on your Google web client.

| Setting | Local value or purpose |
| --- | --- |
| `MONGO_URI` | Connection string including the database name |
| `MONGO_TLS` | `true` for Atlas, `false` only for a local database without TLS |
| `JWT_SECRET` | Random private signing value unique to this environment |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Credentials from the same Google web client |
| `GOOGLE_CALLBACK_URL` | `http://localhost:5050/auth/google/callback` |
| `FRONTEND_URL` | `http://localhost:5173` |
| `PORT`, `NODE_ENV`, `AUTH_BYPASS` | `5050`, `development`, `false` |
| `DISABLE_SCHEDULER` | `true` when another service owns scheduled jobs |

Run `npm --prefix backend run dev` and `npm --prefix frontend run dev` in separate terminals. The demo command `dev:local` always supplies its own settings.

### Develop the extension

Run `npm run build:extension` from the repository root. Open the [extension folder](extension) in VS Code and use an Extension Development Host. In that isolated window, set `codetrackr.apiBase` to `http://localhost:5050`. See the [extension guide](extension/README.md) for commands and settings.

## Tests and builds

Run `npm run setup` first. The backend runs directly in Node.js and has no compilation step.

| From the repository root | What runs |
| --- | --- |
| `npm run build` | Website production bundle and extension type check and bundle |
| `npm run lint` | Frontend ESLint |
| `npm test` | AWS startup checks, API unit and integration tests, frontend tests and extension tests |
| `npm --prefix backend run test:int` | Express API with Supertest and a temporary MongoDB instance |
| `npm --prefix frontend test` | Vitest and Testing Library |
| `npm --prefix extension test` | Extension build and behavioural tests |
| `node ml/test_build_cf_userdata.js` and `node ml/test_fetch_codeforces.js` | Offline data preparation tests |

[CI](.github/workflows/ci.yml) also starts the production API image against a disposable MongoDB container and checks readiness. [Security checks](.github/workflows/security.yml) cover dependency audits and secret scanning. [CodeQL](.github/workflows/codeql.yml) analyzes source code.

## Deployment

### AWS EC2

The [deployment workflow](.github/workflows/aws-deploy.yml) builds the tested commit after CI passes on `main`. It transfers both images and the Compose configuration, verifies startup settings, waits for service health and checks [the public readiness endpoint](https://3-110-103-36.sslip.io/health). A ready API returns `{"status":"ok","db":true}`.

- **Host** — Install Docker and Compose on Ubuntu. Keep `~/codetrackr/.env` private and place the matching Prometheus bearer token in `~/codetrackr/metrics_token`. Caddy serves the website and proxies API requests on the same origin.
- **Production** — Set `SITE_ADDRESS` to the hostname, `MONGO_URI` to the Atlas SRV URI with a database name, `MONGO_TLS=true`, `NODE_ENV=production`, `AUTH_BYPASS=false` and `DISABLE_SCHEDULER=true`. Provide the Google client credentials, `JWT_SECRET`, `METRICS_TOKEN` and `GRAFANA_ADMIN_PASSWORD`. Register `https://<SITE_ADDRESS>/auth/google/callback` in Google Cloud.
- **Isolation** — The [startup guard](backend/scripts/check-aws.js) rejects mixed production and demo settings. Only the local demo target can run the demo seed.
- **Automation** — Configure GitHub Actions secrets `AWS_HOST`, `AWS_SITE_ADDRESS` and `AWS_SSH_KEY`. Verify and pin your own EC2 public host key before using the workflow on a replacement server. The repository and branch checks also need updating for a fork.
- **Private SSH option** — Once the instance is managed by Systems Manager and the GitHub OIDC role can start an SSH session, set repository variables `AWS_REGION`, `AWS_SSM_ROLE_ARN` and `AWS_SSM_INSTANCE_ID`. Setting the instance ID selects the private route. Verify a deployment and an independent admin session before restricting direct SSH.
- **Monitoring** — [Grafana](https://3-110-103-36.sslip.io/grafana/) displays request rates, latency and errors. Prometheus scrapes the API on the private Compose network. Caddy does not publish the API metrics endpoint.

### Shared background jobs

The [team workflow](https://github.com/PratikJambhule/CodeTrackr/actions/workflows/cron.yml) calls the Render API for hourly reminders and linked-account refreshes, plus a daily activity rollup scheduled for 03:30 UTC. The AWS copy disables its internal scheduler to avoid duplicate work against Atlas.

[This repository's monitor](.github/workflows/cron.yml) checks the latest non-skipped result of each team job every six hours. It fails if a job fails or if the most recent notification or rollup is older than 24 or 48 hours respectively. These are alert thresholds. A successful trigger does not guarantee every external provider finished syncing. Run `node .github/scripts/check-shared-jobs.mjs` to inspect the results locally.

## Privacy and security

The extension sends activity counts, durations, language, project and file names, and command categories with success or failure. It excludes file contents, diffs, full paths and raw terminal commands. File and project names can still reveal sensitive context. Pause tracking when needed.

Google sign-in uses a state cookie and an HTTP-only session cookie. Device credentials are revocable. Group invitations are stored as hashes and can expire or be revoked. Verified public account activity can appear on eligible boards. See the [privacy page](https://3-110-103-36.sslip.io/privacy) and [security controls](SECURITY.md).

Keep database URIs, OAuth client secrets, SSH private keys and monitoring tokens out of Git. If a credential is exposed, rotate it at the provider and update every dependent service. Removing the file from the current branch leaves historical copies intact.

## Team and licensing

Built by **Pratik Jambhule**, **Kartik Kharat** and **Soham Budhewar**.

The [MIT license](extension/LICENSE) applies to the VS Code extension. The other components do not declare a repository-wide license.
