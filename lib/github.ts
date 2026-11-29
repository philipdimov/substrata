/**
 * Minimal GitHub REST client for one file in one repository.
 * Only talks to https://api.github.com. Never logs the token or file contents.
 */

// Overridable at build time only for local end-to-end tests against a fake API on the same origin.
const API = process.env.NEXT_PUBLIC_GITHUB_API_URL || 'https://api.github.com'
export const DATA_PATH = 'substrata.enc.json'

export interface RepoRef {
  owner: string
  repo: string
}

export interface RemoteFile {
  text: string
  sha: string
}

export type GitHubErrorKind = 'bad-token' | 'forbidden' | 'not-found' | 'conflict' | 'rate-limited' | 'network' | 'server'

export class GitHubError extends Error {
  constructor(public kind: GitHubErrorKind, message: string, public status?: number) {
    super(message)
    this.name = 'GitHubError'
  }
}

const MESSAGES: Record<GitHubErrorKind, string> = {
  'bad-token': 'GitHub rejected the access token. It may have expired or been revoked — replace it in Settings.',
  forbidden: 'The access token is not allowed to do this. Check it has Contents: read and write on the data repository.',
  'not-found': 'Not found on GitHub.',
  conflict: 'The data file was changed by another device.',
  'rate-limited': 'GitHub rate limit reached. Try again in a few minutes.',
  network: 'Could not reach GitHub. Check your connection.',
  server: 'GitHub returned an unexpected error.',
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)))
  }
  return btoa(bin)
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export class GitHubClient {
  constructor(private token: string, public ref: RepoRef, private fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)) {}

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response
    try {
      res = await this.fetchImpl(`${API}${path}`, {
        ...init,
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers ?? {}),
        },
      })
    } catch {
      throw new GitHubError('network', MESSAGES.network)
    }
    if (res.ok) return res
    throw classify(res)
  }

  private get contentsPath() {
    const { owner, repo } = this.ref
    return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${DATA_PATH}`
  }

  /** Checks the token can see the repository. */
  async checkRepo(): Promise<void> {
    const { owner, repo } = this.ref
    await this.request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`)
  }

  /**
   * Reads the data file. Returns null ONLY when GitHub confirms the file does not exist
   * in a repository the token can read. Any other failure throws.
   * Handles files over 1 MB by falling back to the Git blobs API (up to 100 MB).
   */
  async readFile(): Promise<RemoteFile | null> {
    let res: Response
    try {
      res = await this.request(this.contentsPath)
    } catch (err) {
      if (err instanceof GitHubError && err.kind === 'not-found') {
        // Distinguish "file missing" from "repo missing / not visible to token".
        await this.checkRepo()
        return null
      }
      throw err
    }
    const body = (await res.json()) as { type?: string; sha?: string; content?: string; encoding?: string }
    if (body.type !== 'file' || !body.sha) throw new GitHubError('server', 'Data path is not a file')
    if (body.encoding === 'base64' && body.content) {
      return { text: base64ToUtf8(body.content), sha: body.sha }
    }
    // > 1 MB: content is omitted; fetch the blob by SHA.
    const { owner, repo } = this.ref
    const blobRes = await this.request(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${body.sha}`
    )
    const blob = (await blobRes.json()) as { content?: string; encoding?: string }
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string') {
      throw new GitHubError('server', 'Unexpected blob encoding')
    }
    return { text: base64ToUtf8(blob.content), sha: body.sha }
  }

  /**
   * Creates (sha = null) or updates the data file. GitHub rejects the write with 409/422 if
   * `sha` is not the current version, which is how concurrent edits are detected.
   */
  async writeFile(text: string, sha: string | null, message = 'Update data'): Promise<string> {
    const res = await this.request(this.contentsPath, {
      method: 'PUT',
      body: JSON.stringify({ message, content: utf8ToBase64(text), ...(sha ? { sha } : {}) }),
    })
    const body = (await res.json()) as { content?: { sha?: string } }
    if (!body.content?.sha) throw new GitHubError('server', 'GitHub did not return the new file version')
    return body.content.sha
  }

  /** Looks up the login of the token's owner (used to pre-fill the repository owner). */
  async whoAmI(): Promise<string> {
    const res = await this.request('/user')
    const body = (await res.json()) as { login?: string }
    if (!body.login) throw new GitHubError('server', 'Could not read account name')
    return body.login
  }
}

function classify(res: Response): GitHubError {
  const s = res.status
  if (s === 401) return new GitHubError('bad-token', MESSAGES['bad-token'], s)
  if (s === 404) return new GitHubError('not-found', MESSAGES['not-found'], s)
  if (s === 409 || s === 422) return new GitHubError('conflict', MESSAGES.conflict, s)
  if (s === 403 || s === 429) {
    if (res.headers.get('x-ratelimit-remaining') === '0' || s === 429) {
      return new GitHubError('rate-limited', MESSAGES['rate-limited'], s)
    }
    return new GitHubError('forbidden', MESSAGES.forbidden, s)
  }
  return new GitHubError('server', `${MESSAGES.server} (HTTP ${s})`, s)
}
