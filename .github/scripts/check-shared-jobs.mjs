// Read public results only. Never execute upstream code or send production credentials.
const repo = 'https://api.github.com/repos/PratikJambhule/CodeTrackr'
const maxAgeHours = { notifications: 24, rollup: 48 }
// Hosted runners share unauthenticated API limits. Use the short-lived
// workflow token only with the fixed GitHub API origin.
const headers = { Accept: 'application/vnd.github+json' }
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

async function read(path) {
  const response = await fetch(repo + path, { headers, redirect: 'error', signal: AbortSignal.timeout(10000) })
  if (!response.ok) {
    const remaining = response.headers.get('x-ratelimit-remaining')
    const reason = remaining === '0' ? 'rate limit exhausted' : response.statusText
    throw new Error(`GitHub returned ${response.status} (${reason}) for ${path}`)
  }
  return response.json()
}

const { workflow_runs: runs } = await read(
  '/actions/workflows/cron.yml/runs?event=schedule&status=completed&per_page=50'
)
const latest = new Map()
// An hourly run skips rollup, and a daily run skips notifications.
// Keep the most recent actual result for each, including failures.
for (const run of runs) {
  const { jobs } = await read(`/actions/runs/${run.id}/jobs`)
  for (const job of jobs) {
    if (!Object.hasOwn(maxAgeHours, job.name) || job.conclusion === 'skipped') continue
    if (!latest.has(job.name)) latest.set(job.name, job)
  }
  if (latest.size === Object.keys(maxAgeHours).length) break
}

for (const [name, hours] of Object.entries(maxAgeHours)) {
  const job = latest.get(name)
  const age = Date.now() - Date.parse(job?.completed_at)
  console.log(name, job?.conclusion, job?.completed_at, job?.html_url)
  if (job?.conclusion !== 'success' || !Number.isFinite(age) || age > hours * 3600000) {
    console.error(`::error::Check ${name} in the team repository. Expected a successful latest run within ${hours} hours.`)
    process.exitCode = 1
  }
}
