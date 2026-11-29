// Serves ./out under the base path, the way GitHub Pages does: http://localhost:4173/substrata/
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const basePath = process.env.BASE_PATH ?? '/substrata'
const port = Number(process.env.PORT ?? 4173)
const root = 'out'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith(basePath + '/') && url.pathname !== basePath) {
    res.writeHead(404).end('Not found (outside base path)')
    return
  }
  let rel = decodeURIComponent(url.pathname.slice(basePath.length)) || '/'
  let file = normalize(join(root, rel))
  if (!file.startsWith(root)) return void res.writeHead(400).end()
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/html' }).end(existsSync(join(root, '404.html')) ? readFileSync(join(root, '404.html')) : 'Not found')
    return
  }
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
}).listen(port, () => console.log(`Preview: http://localhost:${port}${basePath}/`))
