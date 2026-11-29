// Static export for GitHub Pages. The site is served from /<repo>/, so everything is
// prefixed with BASE_PATH (default "/substrata"; set BASE_PATH="" to serve from the root).
const basePath = process.env.BASE_PATH ?? '/substrata'

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
}

module.exports = nextConfig
