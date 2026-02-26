# SFTP File Viewer

A small web app for browsing, previewing, and downloading files on a remote SFTP
server. Built with Next.js (App Router) and the
[Astryx](https://github.com/facebook/astryx) design system, and deployable to
Vercel as-is.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/browser-dark.png">
  <img src="docs/browser-light.png" alt="A remote folder listed on the left, with a shell script open in the preview panel on the right" width="100%">
</picture>

Browsers cannot speak SFTP directly, so the app pairs a thin API layer that holds
the SFTP connection with a UI that renders the results.

## Features

- Connect with a password or a private key (ed25519 recommended)
- Browse directories with breadcrumb navigation, a parent button, and refresh
- Directories sort first, then alphabetically
- Filter the current folder by name, and hide or show dotfiles
- Symlinks follow their targets, so a linked folder opens like any other;
  broken links are flagged
- Inline previews for text (syntax-highlighted), images, and PDFs
- Download any file, streamed straight from the server with no size cap
- Credentials are encrypted into an httpOnly session cookie, never held server-side

The app is **read-only**. Upload, rename, and delete are not implemented.

## Requirements

- Node.js 22.12 or newer
- An SFTP server to connect to

## Getting started

```bash
npm install
cp .env.example .env.local
```

Generate a session secret and put it in `.env.local`:

```bash
openssl rand -hex 32
```

Then run the dev server:

```bash
npm run dev
```

Open http://localhost:3000 and fill in your connection details.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/connect-dark.png">
  <img src="docs/connect-light.png" alt="The connection form, with fields for host, port, username, password or private key, and start directory" width="480">
</picture>

`SFTP_SESSION_SECRET` encrypts the credentials stored in the session cookie. It
is **required in production** — the app throws on startup without it rather than
falling back to a weak key. In development, an ephemeral key is generated per
server start, which means sessions drop whenever the dev server restarts.

### Trying it without a server of your own

[Rebex](https://test.rebex.net/) hosts a public read-only SFTP server for
testing. Connect to host `test.rebex.net`, port `22`, username `demo`, password
`password`.

## Deploying to Vercel

1. Push this repo to GitHub and import it in Vercel.
2. Add `SFTP_SESSION_SECRET` as an environment variable, plus `BASIC_AUTH` and
   `SFTP_ALLOWED_HOSTS` if the URL will be reachable by anyone but you (see
   [Security](#security)).
3. Deploy.

No other configuration is needed. The SFTP routes run on the default Node.js
runtime, which `ssh2` needs to open TCP sockets, and `ssh2` is listed in
`serverExternalPackages` so its optional native bindings are not bundled.

## Security

**Put this behind authentication before exposing it publicly.**

`POST /api/sftp/connect` opens a TCP connection to whatever `host` and `port`
the caller supplies — that is what an SFTP client does, but on an open URL it
also makes the deployment a proxy that anyone can point at arbitrary hosts,
including machines on your internal network (an SSRF risk). Out of the box the
app has no login, so on a public deployment anyone who can reach it can drive
it.

The quickest gate is the built-in one. Set `BASIC_AUTH` and every page and API
route asks for those credentials before doing anything:

```bash
BASIC_AUTH=someuser:a-long-random-password
```

Basic auth sends the password with every request, so only use it over HTTPS.
For per-user accounts or SSO, put the app behind Vercel deployment protection
or an access proxy instead.

To stop the deployment being pointed at arbitrary machines, set
`SFTP_ALLOWED_HOSTS` to the servers it should reach:

```bash
SFTP_ALLOWED_HOSTS=sftp.example.com,*.internal.example.com
```

Entries are exact hostnames or `*.` suffixes, matched against the host exactly
as it is typed, so an allowed name cannot be swapped for an IP address.
Connections to anything else are refused with a 403, and an existing session
for a host that is later removed stops working.

Other measures already in place:

- Credentials are encrypted with AES-256-GCM into an httpOnly, SameSite=Strict
  cookie (`Secure` in production), never stored server-side. `SFTP_SESSION_SECRET`
  is the encryption key and is required in production.
- File responses send `X-Content-Type-Options: nosniff`, and active content
  types (SVG, HTML, XML) are always sent as downloads so an untrusted file
  cannot execute script in the app's origin.
- Requested paths are normalized before use; the remote server still enforces
  its own access control.

## How it works

| Route | Purpose |
| --- | --- |
| `POST /api/sftp/connect` | Validates credentials by listing the start directory, then seals them into an httpOnly cookie |
| `GET /api/sftp/list` | Lists a directory |
| `GET /api/sftp/file` | Streams a file inline, or as an attachment with `?download=1` |
| `POST /api/sftp/disconnect` | Clears the session cookie |

Serverless functions are stateless, so connections cannot be pooled between
requests. Every request opens an SFTP connection, does its work, and closes it —
a fresh handshake each time, in exchange for working on Vercel without a
long-lived server. A file response keeps its connection open until the last
byte is sent or the browser cancels. Credentials travel in an AES-256-GCM encrypted cookie rather
than living in server memory.

### Project layout

```
app/
  api/sftp/       Connect, list, file, and disconnect routes
  layout.tsx      Astryx CSS imports and theme provider
  page.tsx        Connect form vs. browser, and the fetch orchestration
proxy.ts          Optional Basic auth gate in front of every route
components/
  ConnectForm     Host, credentials, and start directory
  FileBrowser     Toolbar, breadcrumbs, filter, directory list, detail panel
  FilePreview     Text, image, and PDF rendering plus download actions
lib/
  session.ts      Seals and unseals credentials with AES-256-GCM
  allowlist.ts    Host allowlist check
  basic-auth.ts   Constant-time Basic credential check
  sftp.ts         Connection helper, directory listing, path normalization
  files.ts        Extension, size, and date formatting helpers
test/
  sftp-server.ts  In-process SFTP server the integration tests connect to
docs/             Screenshots used in this README
```

### Known limits

- **25MB previews.** Larger files are not rendered inline. Downloads are
  streamed rather than buffered, so their size is bounded only by how long the
  platform lets a function run.
- **512KB text previews.** Larger text files must be downloaded to read.
- **~4KB of credentials.** They have to fit in a cookie, so large RSA keys are
  rejected. Use an ed25519 key.

## Development

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

Every push and pull request runs lint, typecheck, tests, and a production
build in GitHub Actions (`.github/workflows/ci.yml`).

Tests sit next to the code as `lib/*.test.ts`. The SFTP tests start a real
server in-process on a random local port, so they exercise listing, symlinks,
and streaming end to end without any network access.

The UI is built with Astryx components rather than hand-written CSS.
Layout comes from `VStack`/`HStack`/`Section` instead of `<div>`,
and spacing and color use design tokens rather than raw values. To look up
a component's props:

```bash
npx astryx component Button
npx astryx search "breadcrumbs"
```

## License

MIT — see [LICENSE](LICENSE).
