# Grok Studio Desktop

> Cross-platform Electron app that generates **1,000+ videos in one click** via batch jobs.

![Electron](https://img.shields.io/badge/Electron-32-blue?logo=electron)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![OAuth](https://img.shields.io/badge/OAuth-PKCE-green)

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│                  Electron Main Process                      │
│  main.ts │ preload.ts │ protocol.ts │ childProcess.ts      │
│  Security: sandbox:true, contextIsolation:true              │
│  Deep link: grokstudio://auth/callback                      │
├────────────────────────────────────────────────────────────┤
│          Renderer (React + Vite — NO tokens here)           │
│  Dashboard │ Accounts │ Projects │ Presets │ Batch Monitor  │
│  Gallery │ Settings │ ipcClient.ts (strict channel list)    │
├────────────────────────────────────────────────────────────┤
│            Backend (Fastify child process :3099)            │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────────────┐ │
│  │ Routes   │  │  Services    │  │  Data               │ │
│  │ auth     │  │  oauthPkce   │  │  Prisma / SQLite    │ │
│  │ accounts │  │  tokenVault  │  │  BullMQ / Redis     │ │
│  │ projects │  │  accountSel  │  │  SQLiteQueue (fb)   │ │
│  │ dataset  │  │  worker      │  │  Keytar (OS chain)  │ │
│  │ presets  │  │  promptTmpl  │  └──────────────────────┘ │
│  │ batch    │  │  provClient  │                            │
│  │ exports  │  └──────────────┘                            │
│  └──────────┘                                               │
├────────────────────────────────────────────────────────────┤
│            MockProvider (:3098) — for E2E testing           │
│  OAuth: authorize, token, revoke    Video: create, status   │
└────────────────────────────────────────────────────────────┘
```

## Security

| Rule | Implementation |
|------|---------------|
| **No API key input** | OAuth 2.0 Authorization Code + PKCE via system browser |
| **No tokens in renderer** | IPC contract never returns raw access/refresh tokens |
| **OS Keychain** | Keytar stores refresh tokens (AES-256-GCM file fallback) |
| **PKCE S256** | 64-char verifier, SHA256 challenge, single-use state |
| **State TTL** | 10-minute expiry, validated before exchange |
| **Sandbox** | `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` |
| **Deep Link** | Custom `grokstudio://` protocol for OAuth callback |

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Copy env file
```bash
cp .env.example .env
```

### 3. Initialize database
```bash
npm run prisma:generate
npm run prisma:push
```

### 4. (Optional) Start Redis
```bash
docker compose up -d
```
> Falls back to SQLite queue if Redis is unavailable.

### 5. Start MockProvider (for testing)
```bash
npm run mock:provider
```

### 6. Run in development
```bash
npm run electron:dev
```

## Build Installers
```bash
npm run build
npm run electron:build
```

Output in `release/`: `.exe` (NSIS), `.dmg`, `.AppImage`, `.deb`

## Folder Structure

```
apps/desktop/
├── electron/
│   ├── main.ts              # Window, IPC, security
│   ├── preload.ts           # Strict channel allowlist
│   ├── protocol.ts          # grokstudio:// deep link
│   └── childProcess.ts      # Backend spawner
├── renderer/src/
│   ├── pages/               # 7 pages (Login, Dashboard, Project, etc.)
│   ├── components/          # Layout
│   ├── store/               # React context store
│   └── api/ipcClient.ts     # Typed IPC wrapper
├── backend/
│   ├── server.ts            # Fastify + IPC handler routing
│   ├── routes/              # 7 route modules
│   ├── services/            # oauthPkce, tokenVault, worker, etc.
│   ├── prisma/schema.prisma # 8 models
│   └── mockProvider.ts      # Mock OAuth + video server
└── shared/types.ts          # IPC contract + models
```

## IPC Contract

**Invoke channels** (renderer → main → backend):
`auth.startLogin`, `auth.disconnect`, `accounts.list`,
`projects.create/list/get`, `dataset.pasteText/importCSV/importImages/list`,
`presets.list/create/update`, `batch.start/pause/resume/cancel/get`,
`jobs.list`, `exports.exportCSV/bulkDownload`,
`settings.get/update`, `dialog.selectFolder`

**Event channels** (backend → main → renderer):
`auth:connected`, `auth:error`, `batch:progress`, `job:update`, `batch:status`

⚠️ **No raw tokens ever cross to the renderer process.**

## Default Presets (6)

| Preset | Template |
|--------|----------|
| UGC Testimonial | Authentic testimonial about `{{text}}` |
| Product Showcase | Studio-lit product showcase of `{{text}}` |
| TikTok Outfit Check | Trendy outfit transition for `{{text}}` |
| Cinematic B-roll | Slow-motion footage of `{{text}}` |
| Minimal Clean Promo | Minimalist promo for `{{text}}` |
| SMS Story | Animated text conversation about `{{text}}` |

## License

MIT
