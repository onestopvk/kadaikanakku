# Kadai Kanakku (கடை கணக்கு)

Mobile-first Tamil & English shop billing, cash/UPI income, expense tracker, and profit ledger built with **React 19**, **Vite 8**, **Tailwind CSS v4**, and **Hono** on **Cloudflare Workers**, backed by **Upstash Vector**, and packaged for Android with **Capacitor 8** (`com.kadaikanakku.app`).

---

## Features

- **Quick Counter Billing & Custom Entry**: Fast elevated tile pad, inline quantity stepper, quick amount (`₹`) entry, repeat last order, bill preview, and a floating mobile bill tray.
- **Simple Mode (Elder-Friendly)**: Toggleable mode under Settings/Account that hides Billing and shows large, high-contrast Cash/UPI income, expense, and Ledger views.
- **Backdated Entries**: Optional date picker across Bills, Expense/Income, Simple Entry, and Personal Expenses.
- **Ledger & Historical Navigation**: Hero profit summary card (Income, Cash/UPI split, Expense, Net Profit) with Day (calendar jump), 7 Days, Month, and Year drill-down.
- **Simplified Mobile Navigation**: Focused bottom bar (**Bill · Entry · Ledger · More**, or **Entry · Ledger · More** in Simple Mode) with a flat **More** hub that links directly to Personal Expenses, Daily Checklist, Shop Admin sections (Products, Expense Categories, Edit Checklist, Staff & OTP, Contacts, Shop & Preferences, Sync & Backup), Language toggle, and Sign Out.
- **Daily Checklist (Safe Split)**:
  - Main-page top-right checklist sheet is **tick & untick only** (auto-resets daily).
  - Full **Add / Modify / Open-Close Phase / Delete / Reset** lives under **More → Edit Checklist**, gated by an **Edit toggle switch** (OFF by default).
- **Contacts & Full Backup**: Important shop contacts directory and full JSON export/import backup.
- **Multi-Role Auth & Cloud Sync**: Super Admin, Shop Admin, and Staff accounts with OTP activation/reset and Upstash Vector cloud sync.
- **Android Native Extras**: Persistent sessions with 4-digit quick PIN lock, home-screen quick-action widgets, dynamic launcher icon switching, and automatic APK update popup backed by `/api/apk/info` & `/api/apk/download`.

---

## Prerequisites

- **Node.js 22 LTS** or newer (required by Vite 8 and Capacitor 8 CLI)
- **npm** (bundled with Node.js; on Windows PowerShell use `npm.cmd` / `npx.cmd` if script execution policy blocks `.ps1`)
- **For Android APK builds**:
  - **JDK 21**
  - **Android SDK 36** (`minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`)

---

## Environment Setup

Keep public frontend configuration in `.env` and backend Worker secrets in `.dev.vars` (never commit `.env` or `.dev.vars`).

### 1. Frontend Public Variables (`.env`)

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `VITE_APP_NAME` | Optional app display title override (defaults to `Kadai Kanakku`) |
| `VITE_API_URL` | Deployed backend origin (e.g. `https://kadai-kanakku.your-subdomain.workers.dev`). **Used only inside the Android app**; web builds use same-origin `/api/*` routes. |

### 2. Backend Worker Secrets (`.dev.vars` locally / Wrangler secrets in production)

Copy `.dev.vars.example` to `.dev.vars`:

```bash
cp .dev.vars.example .dev.vars
```

| Variable | Purpose |
| --- | --- |
| `SUPER_ADMIN_EMAIL` | Super Admin login email |
| `SUPER_ADMIN_PASSWORD` | Super Admin login password |
| `ADMIN_SESSION_SECRET` | Secret used to sign auth session tokens |
| `UPSTASH_VECTOR_REST_URL` | Upstash Vector REST endpoint URL |
| `UPSTASH_VECTOR_REST_TOKEN` | Upstash Vector REST bearer token |
| `UPSTASH_VECTOR_NAMESPACE` | Upstash namespace (defaults to `kadai-kanakku`) |
| `ALLOWED_ORIGINS` | Comma-separated allowed web origins for CORS (Capacitor origins are allowed automatically) |

In Cloudflare Workers production, set secrets via Wrangler:

```bash
npx wrangler secret put SUPER_ADMIN_EMAIL
npx wrangler secret put SUPER_ADMIN_PASSWORD
npx wrangler secret put ADMIN_SESSION_SECRET
npx wrangler secret put UPSTASH_VECTOR_REST_URL
npx wrangler secret put UPSTASH_VECTOR_REST_TOKEN
npx wrangler secret put ALLOWED_ORIGINS
```

---

## Local Development

```bash
npm install
npm run dev
```

Starts the Vite dev server alongside the Cloudflare Worker Hono backend (`/api/*`) on the same origin.

Type-check at any time:

```bash
npm run lint
```

---

## NPM Scripts

| Script | Command | Description |
| --- | --- | --- |
| `npm run dev` | `vite` | Start local Vite + Cloudflare Worker dev server |
| `npm run build` | `vite build` | Build production web client (`dist/client`) and Worker bundle |
| `npm run preview` | `vite preview` | Preview the production build locally |
| `npm run deploy` | `vite build && wrangler deploy` | Build production assets and deploy to Cloudflare Workers |
| `npm run cap:sync` | `npm run build && npx cap sync android` | Build the web bundle and sync assets/plugins into `android/` |
| `npm run cap:open:android` | `npx cap open android` | Open the `android/` project in Android Studio |
| `npm run clean` | `rm -rf dist` | Remove the `dist/` build directory |
| `npm run lint` | `tsc --noEmit` | Run TypeScript type-checking |

---

## Web & API Deployment

```bash
npm run lint
npm run build
npm run deploy
```

Set `VITE_API_URL` in `.env` to the deployed `*.workers.dev` (or custom domain) URL before building the Android APK.

---

## Logo Customization

- **Web / In-App Logo**: Replace `public/logo.svg`
- **Android Default Launcher Logo**: Replace `android/app/src/main/res/drawable/ic_own_logo_image.png` (both adaptive and legacy launcher XML drawables reference this single asset)

---

## Building the Signed Android APK

1. Ensure `VITE_API_URL` in `.env` points to your live HTTPS backend URL.
2. Bump `version` in `package.json` and `versionCode` / `versionName` in `android/app/build.gradle` for each release so Android installs updates in-place.
3. Configure signing via gitignored `android/keystore.properties` (or env vars `KK_STORE_FILE`, `KK_STORE_PASSWORD`, `KK_KEY_ALIAS`, `KK_KEY_PASSWORD`). Never commit `*.jks`, `*.keystore`, `keystore.properties`, or `local.properties`.
4. Build and sync web assets with `CAPACITOR_BUILD=1` so `backend/resources/apk/*.apk` is **never** bundled inside the APK:

   **Windows (PowerShell):**
   ```powershell
   $env:CAPACITOR_BUILD = "1"
   npm.cmd run cap:sync
   Push-Location android
   .\gradlew.bat clean assembleRelease --no-daemon
   Pop-Location
   ```

   **macOS / Linux:**
   ```bash
   CAPACITOR_BUILD=1 npm run cap:sync
   cd android && ./gradlew clean assembleRelease --no-daemon
   ```

5. Signed output path:
   ```text
   android/app/build/outputs/apk/release/app-release.apk
   ```
   Copy/rename it to `kadai-kanakku-v<version>.apk` for GitHub Releases and place a copy in `backend/resources/apk/` (gitignored).

---

## Web APK Download & Auto-Update Flow

When a signed `.apk` (for example, `kadai-kanakku-v1.0.0.apk`) is placed in `backend/resources/apk/`:

- During `npm run build` / `npm run deploy`, Vite copies the newest `.apk` to `dist/client/apk/` and writes `dist/client/apk/manifest.json` including its parsed `version`.
- `GET /api/apk/info` serves `{ available, filename, version, sizeBytes, updatedAt, downloadUrl }`.
- `GET /api/apk/download` serves the latest `.apk`.
- On **web**, the **Download APK** card appears on the sign-in screen and inside Account/Settings.
- On **Android**, the app compares `App.getInfo().version` against `/api/apk/info` on startup and shows an update popup linking to `/api/apk/download` whenever a newer version is deployed (with per-version **Later** dismissal).
