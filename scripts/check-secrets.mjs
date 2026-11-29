// Fails if tracked files (or, with --history, any commit) contain likely secrets or personal data files.
// Usage: node scripts/check-secrets.mjs [--history]
import { execSync } from 'node:child_process'

const PATTERNS = [
  [/gh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/github_pat_[A-Za-z0-9_]{40,}/, 'GitHub fine-grained token'],
  [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, 'JWT (e.g. Supabase key)'],
  [/[a-z0-9]{20}\.supabase\.co/, 'Supabase project URL'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'],
]
const BAD_FILES = [/(^|\/)\.env(\.|$)(?!.*example)/, /\.csv$/i, /(^|\/)private\//, /\.enc\.json$/]
const ALLOWED_FILES = [/^test\/fixtures\//]

const sh = (cmd) => execSync(cmd, { encoding: 'utf8', maxBuffer: 1 << 28 })
const history = process.argv.includes('--history')
const problems = []

const files = history ? sh('git log --all --pretty=format: --name-only').split('\n') : sh('git ls-files').split('\n')
for (const f of new Set(files.filter(Boolean))) {
  if (ALLOWED_FILES.some((r) => r.test(f))) continue
  if (BAD_FILES.some((r) => r.test(f))) problems.push(`file should not be committed: ${f}`)
}

const text = history ? sh('git log --all -p --no-color') : sh('git grep -I -n -e . -- . ":!package-lock.json"')
for (const [re, label] of PATTERNS) {
  const m = text.match(new RegExp(re.source, 'g'))
  if (m) problems.push(`${label}: ${m.length} match(es)`)
}

const msgs = history ? sh('git log --all --format=%B') : ''
for (const [re, label] of PATTERNS) if (re.test(msgs)) problems.push(`${label} in a commit message`)

if (problems.length) {
  console.error('Secret/personal-data check FAILED:\n  ' + problems.join('\n  '))
  process.exit(1)
}
console.log(`Secret/personal-data check passed (${history ? 'full history' : 'tracked files'}).`)
