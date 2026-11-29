// Runs after `next build` (static export to ./out):
//  1. Adds a Content-Security-Policy <meta> to every HTML page. GitHub Pages cannot send
//     headers, so the policy lives in the page. Next.js inlines a few bootstrap scripts;
//     each is allowed by its SHA-256 hash instead of allowing inline scripts in general.
//  2. Writes the web app manifest with the right base path.
//  3. Adds .nojekyll so GitHub Pages serves the _next folder.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = 'out'
const basePath = process.env.BASE_PATH ?? '/substrata'

function* htmlFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* htmlFiles(p)
    else if (name.endsWith('.html')) yield p
  }
}

export function buildCsp(scriptHashes) {
  return [
    "default-src 'none'",
    `script-src 'self' ${scriptHashes.map((h) => `'sha256-${h}'`).join(' ')}`.trim(),
    // React/Next and Recharts set inline style attributes; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://api.github.com",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "frame-src 'none'",
  ].join('; ')
}

const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g

let pages = 0
for (const file of htmlFiles(OUT)) {
  let html = readFileSync(file, 'utf8')
  if (html.includes('http-equiv="Content-Security-Policy"')) continue
  const hashes = new Set()
  for (const m of html.matchAll(INLINE_SCRIPT)) {
    if (m[1].length === 0) continue
    hashes.add(createHash('sha256').update(m[1], 'utf8').digest('base64'))
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${buildCsp([...hashes])}"/>`
  const charset = html.match(/<meta charSet="utf-8"\/>|<meta charset="utf-8"\/?>/i)
  if (charset) html = html.replace(charset[0], charset[0] + meta)
  else html = html.replace(/<head>/i, `<head>${meta}`)
  if (!html.includes(meta)) throw new Error(`Could not add CSP to ${file}`)
  writeFileSync(file, html)
  pages++
}

const manifest = {
  name: 'Substrata',
  short_name: 'Substrata',
  description: 'Personal substance consumption tracker',
  start_url: `${basePath}/`,
  scope: `${basePath}/`,
  display: 'standalone',
  background_color: '#0f0f11',
  theme_color: '#0f0f11',
  icons: [
    { src: `${basePath}/icon-192.png`, sizes: '192x192', type: 'image/png' },
    { src: `${basePath}/icon-512.png`, sizes: '512x512', type: 'image/png' },
    { src: `${basePath}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}
writeFileSync(join(OUT, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2))
writeFileSync(join(OUT, '.nojekyll'), '')
console.log(`postbuild: CSP added to ${pages} pages, manifest written for base path "${basePath}"`)
