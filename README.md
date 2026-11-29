# Substrata

A private, single-user tracker for substance use (alcohol, nicotine, caffeine, or anything else). It runs entirely in your browser as a static site on GitHub Pages. Your data is **encrypted in the browser** and stored as one file in a **private** GitHub repository you own. There is no server, no database, no account, no analytics and no third-party scripts.

> ⚠️ **If you forget your password, your data cannot be recovered.** Not by you, not by GitHub, not by anyone. There is no reset. Keep the password in a password manager, and export a backup now and then (Settings → Backups).

---

## How it works

| Piece | Where | Contents |
|---|---|---|
| `substrata` (public repo) | GitHub Pages | The app's code only. No data, no secrets. |
| `substrata-data` (private repo) | GitHub | One file, `substrata.enc.json`, which is encrypted. |
| Your browser | localStorage | Your access token, **encrypted with your password**, plus any unsaved changes, also encrypted. |

- **Encryption:** Web Crypto only. A key is derived from your password with PBKDF2-SHA-256 (600,000 iterations, random 16-byte salt) and used with AES-256-GCM, with a fresh random 12-byte IV on every save. The salt, IV and iteration count are stored next to the ciphertext. Data is gzip-compressed before encryption.
- **Your password is never stored.** The decrypted token and data exist only in memory while the app is unlocked.
- **Several devices:** each device stores its own encrypted copy of a token; the same password works everywhere. When you set up a second device, the app first checks that your password decrypts the existing file, and it never overwrites existing data because of a wrong password or a failed read.
- **Conflicts:** every save includes the file's SHA. If another device saved in the meantime, GitHub rejects the write; the app re-fetches, merges by entry ID (deletions included, newest edit wins) and retries. Entries are never dropped silently.
- **Offline or failed saves:** the top bar shows *Saving…*, *Saved* or *Not saved*. Unsaved entries stay on screen (marked *unsaved*) and in an encrypted copy on the device, and are saved on retry or next unlock.
- **Content Security Policy:** every page only allows scripts from the site itself (plus Next.js's inline bootstrap scripts, by hash) and network connections only to the site and `api.github.com`.

---

## Setup

You need a GitHub account. Steps 1–3 are done once. Step 4 is done on each device.

### 1. Create the private data repository

1. On GitHub, click **+ → New repository**.
2. Name it `substrata-data`, choose **Private**, and tick **Add a README file** so the repository isn't empty.
3. Click **Create repository**. Leave it empty otherwise; the app creates its file there.

### 2. Publish the app (the public `substrata` repository)

1. Create a **public** repository named `substrata` (empty, no README).
2. On your computer, push this code to it (see *Working on the code* below).
3. In the `substrata` repository, open **Settings → Pages**, and under **Build and deployment → Source** choose **GitHub Actions**.
4. Open the **Actions** tab. The *Deploy to GitHub Pages* workflow runs on every push to `main`. When it turns green, the app is live at `https://<your-username>.github.io/substrata/`.

If you name the repository something else, the workflow uses that name as the URL path automatically.

### 3. Create an access token (fine-grained, data repo only)

1. GitHub → your avatar → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Token name:** e.g. `substrata phone`. You can create one token per device.
3. **Expiration:** your choice (for example 90 days or 1 year). The app will tell you when it expires.
4. **Repository access:** *Only select repositories* → `substrata-data`.
5. **Permissions → Repository permissions → Contents:** *Read and write*. Leave everything else as *No access*. (*Metadata: Read-only* is added automatically.)
6. Click **Generate token** and copy it. You will paste it into the app, and nowhere else.

Never paste the token into chats, issues, commit messages or code.

### 4. Set up each device

**On your computer**

1. Open `https://<your-username>.github.io/substrata/`.
2. Paste the token. Leave **Owner** blank (it is filled from the token) and keep **Repository** as `substrata-data`. Click **Connect**.
3. **First device:** choose a long password (at least 12 characters, e.g. four random words), type it twice, and click **Create encrypted data**. Alcohol, Nicotine and Caffeine are added to start you off.
   **Any later device:** enter the same password and click **Unlock**. If it's wrong, nothing is changed.

**On your phone (iPhone)**

1. Open the app URL in **Safari**.
2. Do the same as on the computer: paste a token (copy it from your password manager, or generate a separate token for the phone) and enter your password.
3. Tap the **Share** button → **Add to Home Screen** → **Add**. Open Substrata from the home-screen icon from now on.

**On your phone (Android)**

1. Open the app URL in **Chrome** and set it up as above.
2. Tap **⋮ → Add to Home screen** (or **Install app**).

---

## Day to day

- **Lock** (top right) clears everything decrypted from memory. The app also **locks itself** after 10 minutes without activity (change it in Settings).
- **Token expired?** The app shows a *Replace access token* screen when you unlock. Create a new token (step 3) and paste it there, or use **Settings → Replace access token** at any time.
- **Change password:** Settings → Change password. This re-encrypts the data file. Other devices ask for the new password the next time they unlock.
- **Forget this device:** on the lock screen or in Settings. Removes the encrypted token and any unsaved changes from that browser. Your data on GitHub is not touched. Use it on a lost or shared device, together with revoking that device's token on GitHub.
- **Backups:** Settings → *Export JSON* (complete backup) or *Export CSV* (for spreadsheets). Exports are **not encrypted**, so store them carefully. *Restore from JSON backup* merges a backup into your data without removing anything.

### CSV import

Import → drop a `.csv` file.

- **Streaks (iOS)** exports are detected automatically: only completed entries are imported, and `dose_N_value`/`dose_N_unit` columns become multi-part doses.
- Any other CSV: map the **Date**, **Substance**, **Dose** and **Notes** columns. If there is no dose column, doses like `130mg + 60mg`, `2x Pills` or `3 Pints` are read from the notes.
- **Substance matching:** each value in the CSV is matched to your substances by name (ignoring case, spaces and hyphens). Choose another, skip it, or pick **+ Create "…"** to add it as a new substance.
- **Date formats:** `YYYYMMDD`, `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY/MM/DD`, `D/M/YYYY`, `M/D/YYYY`. Ambiguous dates such as `03/04/2024` are read day-first. Date-only rows are stored at 12:00 local time.
- **Duplicates:** a row with the same date/time and substance as an existing entry is skipped, so importing the same file twice is safe.

### Large data

The data file is compressed before it is encrypted. Files over 1 MB are read through GitHub's Git Blobs API, which supports up to 100 MB. For scale, 12,000 entries with notes come to roughly 1.1 MB.

---

## Data format

The decrypted file (and the JSON backup) looks like this:

```json
{
  "schemaVersion": 1,
  "substances": [{ "id": "…", "name": "Caffeine", "unit": null, "color": "#8b5cf6", "created_at": "…", "updated_at": "…" }],
  "logs": [{
    "id": "…", "substance_id": "…", "logged_at": "2025-01-01T08:30:00.000Z",
    "dose": 190, "dose_unit": "mg", "doses": [{ "value": 130, "unit": "mg" }, { "value": 60, "unit": "mg" }],
    "rating": 7, "notes": "…", "location": "…", "created_at": "…", "updated_at": "…"
  }],
  "tombstones": [{ "id": "…", "kind": "log", "deleted_at": "…" }]
}
```

`tombstones` record deletions so they reach every device. The file in the repository wraps the encrypted form of this:

```json
{ "format": "substrata-encrypted", "v": 1, "purpose": "data",
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<base64>" },
  "cipher": { "name": "AES-GCM", "iv": "<base64>" },
  "compression": "gzip", "ciphertext": "<base64>" }
```

---

## Working on the code

Requires Node.js 20+.

```bash
npm install
npm test            # unit tests: encryption, conflict merging, sync retries, CSV import
npm run typecheck
npm run build       # static export to ./out, served under /substrata
npm run preview     # serves ./out at http://localhost:4173/substrata/
npm run dev         # development server at http://localhost:3000/substrata/
npm run check:secrets   # scans tracked files for tokens, keys and data files
```

- `BASE_PATH` sets the URL prefix (default `/substrata`; `BASE_PATH= npm run build` serves from the root).
- The development server has no Content Security Policy. It is added to the built pages by `scripts/postbuild.mjs`.
- Keep personal CSVs in `private/`, which git ignores, as are `*.csv` and `.env*` files.

### Project layout

```
app/                     pages (all client-side): dashboard, calendar, log, import, substances, settings
components/auth/         setup, unlock, token and password screens
lib/crypto.ts            PBKDF2 + AES-GCM envelope
lib/github.ts            GitHub Contents/Blobs API client
lib/data/                schema, merge, sync (save with conflict retry), operations, export
lib/device.ts            encrypted token and pending-changes storage on the device
lib/store.tsx            app state: unlock, auto-lock, saving
lib/import.ts            CSV import logic
scripts/postbuild.mjs    Content Security Policy, web app manifest
.github/workflows/       build, test and deploy to GitHub Pages
```

### Security notes and limits

- Anyone who can run JavaScript on the app's page while it is unlocked could read your data. The Content Security Policy and the lack of third-party code are there to prevent that. Don't add analytics, CDNs or browser extensions you don't trust.
- GitHub Pages cannot send HTTP headers, so the policy is set in a `<meta>` tag. That means `frame-ancestors` (clickjacking protection) is not available.
- The repository name and the fact that you use Substrata are visible to GitHub. The contents of your data are not.
- PBKDF2 with 600,000 iterations slows down password guessing but doesn't stop it for weak passwords. Use a long one.
