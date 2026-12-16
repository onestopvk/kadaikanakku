# Kadai Kanakku (கடை கணக்கு)

Mobile-first Tamil & English shop billing, cash/UPI income, expense tracker, and profit ledger built with **React 19**, **Vite 8**, **Tailwind CSS v4**, and **Hono** on **Cloudflare Workers**, backed by **Upstash Vector**, and packaged for mobile with **Capacitor 8** (`com.kadaikanakku.app`).

---

## Features

- **Quick Counter Billing & Custom Entry**: Fast tile-based billing pad, quick quantities, custom amount (`₹`) modal, repeat last order, and bill preview.
- **Simple Mode (Elder-Friendly)**: Toggleable mode under Settings/Account that hides Billing and gives a large-button screen for Cash/UPI income, expense entries, and the Ledger.
- **Backdated Entries**: Optional non-intrusive date picker across Bills, Expense/Income, and Simple Entry to record yesterday's or older dated transactions.
- **Ledger & Historical Navigation**: View totals by Day (with any-date calendar jump), 7 Days, Month (with previous month/year selectors), and Year (with monthly breakdown drill-down).
- **Daily Checklist, Contacts & Backup**: Shop Open/Close checklist (auto-resets daily), important shop contacts directory, and full JSON export/import backup.
- **Multi-Role Auth & Cloud Sync**: Super Admin, Shop Admin, and Staff accounts with OTP activation/reset and Upstash Vector cloud backup/restore.
- **Android Native Extras**: Persistent sessions with 4-digit quick PIN lock (Android app only), home-screen quick-action widgets, and dynamic launcher icon switching in Settings.

---

## Prerequisites

- **Node.js 22 LTS** or newer (required by Vite 8 and Capacitor 8 CLI)
- **npm** (bundled with Node.js)
- **For Android APK builds**:
  - **JDK 21**
  - **Android Studio** with **Android SDK 36** (`minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`)

---

## Environment Setup

Keep public frontend configuration in `.env` and private backend secrets in `.dev.vars` (never commit `.env` or `.dev.vars`).

### 1. Frontend Public Variables (`.env`)

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `VITE_APP_NAME` | Optional app display title override (defaults to `Kadai Kanakku`) |
| `VITE_API_URL` | Deployed backend origin (e.g. `https://kadai-kanakku.your-subdomain.workers.dev`). **Used only inside the Android app**; web builds always use same-origin `/api/*` routes. |

### 2. Backend Worker Secrets (`.dev.vars` for local dev / Wrangler secrets for production)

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

In Cloudflare Workers production, set these secrets with Wrangler:

```bash
npx wrangler secret put SUPER_ADMIN_EMAIL
npx wrangler secret put SUPER_ADMIN_PASSWORD
npx wrangler secret put ADMIN_SESSION_SECRET
npx wrangler secret put UPSTASH_VECTOR_REST_URL
npx wrangler secret put UPSTASH_VECTOR_REST_TOKEN
npx wrangler secret put ALLOWED_ORIGINS
```

---

## Install & Run Locally

```bash
npm install
npm run dev
```

This starts the Vite development server with the Cloudflare Worker Hono backend (`/api/*`) on the same origin.

Type-check the codebase at any time:

```bash
npm run lint
```

---

## NPM Scripts

| Script | Command | Description |
| --- | --- | --- |
| `npm run dev` | `vite` | Start local Vite + Cloudflare Worker dev server |
| `npm run build` | `vite build` | Build production web client (`dist/client`) and Cloudflare Worker bundle |
| `npm run preview` | `vite preview` | Preview the production build locally |
| `npm run deploy` | `vite build && wrangler deploy` | Build production assets and deploy to Cloudflare Workers |
| `npm run cap:sync` | `npm run build && npx cap sync android` | Build the web bundle and sync assets/plugins into `android/` |
| `npm run cap:open:android` | `npx cap open android` | Open the `android/` project in Android Studio |
| `npm run clean` | `rm -rf dist` | Remove the `dist/` build directory |
| `npm run lint` | `tsc --noEmit` | Run TypeScript type-checking across the project |

---

## Build & Deploy (Web + API)

1. Build and verify:

   ```bash
   npm run lint
   npm run build
   ```

2. Deploy frontend + Hono API to Cloudflare Workers:

   ```bash
   npm run deploy
   ```

   Take note of the deployed `*.workers.dev` (or custom domain) URL—you will set it as `VITE_API_URL` when building the Android APK.

---

## Developer Logo Customization

The app logo is developer-managed in the codebase (no end-user image upload):

- **Web / In-App Logo**: Replace `/public/logo.svg`
- **Android Default Launcher Logo**: Replace `/android/app/src/main/res/drawable/ic_own_logo_image.png`

---

## Build Android APK

> Make sure `VITE_API_URL` in `.env` points to your deployed backend URL (HTTPS) before running `cap:sync`—the Android APK calls that API host (and never uses localhost unless running on an emulator/tunnel).

### Step 1: Build web assets & sync Capacitor Android

```bash
npm run cap:sync
```

This builds `dist/client` and copies it into `android/app/src/main/assets/public/`.

### Step 2: Build the Debug APK via Gradle

**macOS / Linux:**

```bash
cd android
./gradlew assembleDebug
```

**Windows (PowerShell / CMD):**

```powershell
cd android
.\gradlew.bat assembleDebug
```

Generated Debug APK location:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

You can install it on a USB-connected phone (with USB Debugging enabled) using:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

### Step 3: Build a Release APK or Play Store AAB (Optional)

- **Unsigned Release APK** (for testing; sign with your keystore before distributing):

  ```bash
  cd android
  ./gradlew assembleRelease
  # Output: android/app/build/outputs/apk/release/app-release-unsigned.apk
  ```

- **Play Store App Bundle (`.aab`)**:

  ```bash
  cd android
  ./gradlew bundleRelease
  # Output: android/app/build/outputs/bundle/release/app-release.aab
  ```

- **Or build/sign visually in Android Studio**:

  ```bash
  npm run cap:open:android
  ```

  Then use **Build → Build Bundle(s) / APK(s) → Build APK(s)** or **Build → Generate Signed Bundle / APK...**.

### Step 4: Host the APK for Web Download (Optional)

Copy your built `.apk` (for example, `kadai-kanakku.apk`) into:

```text
backend/resources/apk/
```

The web app automatically detects the latest `.apk` in `backend/resources/apk/` and enables the **Download APK** button on the sign-in page and inside Shop Settings / Account (and packages it into `dist/client/apk/` on `npm run build` / `npm run deploy`).

