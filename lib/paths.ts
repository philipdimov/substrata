/** Prefixes a public asset path with the site's base path (Link and router do this automatically). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
export const asset = (p: string) => `${BASE_PATH}${p}`
