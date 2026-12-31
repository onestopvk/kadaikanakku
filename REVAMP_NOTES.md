# UI/UX Revamp Notes (v1.0.0)

Summary of the visual redesign, navigation simplification, checklist workflow updates, and in-app APK update flow.

## Design System & Shell
- **Modern fintech visual system** (`src/index.css`): softer `#F2F4F7` canvas, subtle elevated card surfaces (`.surface-card`, `.surface-elevated`) replacing stacked borders, Emerald `#0D6E52` soft tints (`#E8F5F0`), Tamil-friendly line heights, and smooth slide-up/fade/toast CSS animations respecting `prefers-reduced-motion`.
- **Shared UI primitives** (`src/components/ui/index.tsx`): `SurfaceCard`, `ActionButton`, `SegmentedControl`, `SectionHeader`, `ListRow`, `BottomSheet`, `StatTile`, and `EmptyState`.
- **Simplified mobile navigation** (`src/App.tsx`):
  - Bottom bar reduced to **Bill · Entry · Ledger · More** (or **Entry · Ledger · More** in Simple Mode) with pill active indicators and readable `11px` labels.
  - Mobile top bar simplified to brand/title + 1 contextual action (Back button on secondary views or compact Checklist pill on primary screens).
  - Desktop nav updated to pill tabs inside the header.
- **Direct More Hub** (`src/components/MoreHubSheet.tsx`):
  - Displays user/shop identity, **Personal Expenses**, quick **Daily Checklist**, inline **Language (`தமிழ்` / `EN`)** toggle, and **Sign Out**.
  - For Shop Admins, lists all management sections directly (**Products & Prices**, **Expense Categories**, **Edit Checklist**, **Staff & OTP**, **Contacts**, **Shop & Preferences**, **Sync & Backup**) — eliminating the nested mobile menu inside `ShopAdminView`.

## Core Daily Screens
- **Ledger (`LedgerView.tsx`)**: Hero Emerald/Rose gradient profit card with translucent Income (`Cash`/`UPI` split) and Expense tiles, pill range controls, borderless period selectors, and grouped transaction feed.
- **Expense & Simple Entry (`ExpenseView.tsx`, `SimpleEntryView.tsx`)**: Soft tinted hero `₹` amount card at top with rounded-full quick-add chips (`+₹50`–`+₹1000`), solid active category pills, cleaner Cash/UPI toggle, and elevated recent-entries cards (extra-large targets retained in Simple Mode).
- **Billing (`BillingView.tsx`)**: Elevated product tiles with clearer selected ring and inline stepper, pill category/repeat strips, floating dark-glass mobile bill tray, and no duplicate mobile checklist button.
- **Personal Expenses (`PersonalExpenseView.tsx`)**: Warm amber hero monthly-spend card (`Today` and `All Time` inside), soft tinted amount panel, pill categories, and cleaner search/filter bar.
- **Auth & PIN Lock (`AuthScreen.tsx`, `PinLockScreen.tsx`)**: Elevated `rounded-3xl` cards on `#F2F4F7`, cleaner mode switchers, and tactile numeric keypad with glowing PIN dots.
- **Sheets & Modals (`SheetsAndModals.tsx`, `DailyTodoSheet.tsx`, `LocalBackupSheet.tsx`, `ContactsView.tsx`, `ShopAdminView.tsx`, `SuperAdminView.tsx`)**: Smooth slide-up/fade animations, borderless elevation, and safe-area bottom padding.

## Daily Checklist Separation
- **Top-right quick checklist (`DailyTodoSheet.tsx`)**: Tick and untick only — Add, Delete, and Reset controls are removed to prevent accidental edits during daily counter use.
- **Settings checklist editor (`ChecklistSettingsPanel.tsx`)**: Accessible from **More → Edit Checklist** (and the **Checklist** tab on desktop). Includes an **Edit toggle switch** (OFF by default); turning it ON enables adding tasks, editing text, switching between **Open / Close** phases, deleting (with confirmation), and resetting today's checks.
- **Sync support**: Added `updateTodoItem()` in `useShopGenericTable.ts` (exposed as `dailyTodo.updateItem` in `useShopStore.ts`) so edits persist locally and sync to Upstash Vector.

## Management, Admin & Auto-Updates
- **Shop Admin (`ShopAdminView.tsx`)**: Flat mobile drill-in directly from **More** with the exact section title in the mobile header (desktop retains pill sub-navigation).
- **Auto APK Update Check (`useAppUpdateCheck.ts`, `AppUpdateModal.tsx`)**:
  - `vite.config.ts` and `src/app.ts` now include `version` in `manifest.json` and `/api/apk/info`.
  - On Android native launch, compares installed `App.getInfo().version` against `/api/apk/info`; silently ignores offline errors and remembers **Later** per version.
  - Displays a Tamil/English update bottom sheet (`vCurrent → vLatest` + size) that downloads from `/api/apk/download` for in-place upgrades.
- **Build safeguard (`vite.config.ts`)**: `CAPACITOR_BUILD=1` skips copying `backend/resources/apk/*.apk` into `dist/client/apk/` so native APK builds never embed an older APK.

## Build Details
- **Package**: `com.kadaikanakku.app` (`versionCode: 1`, `versionName: 1.0.0`)
- **Output**: `android/app/build/outputs/apk/release/kadai-kanakku-v1.0.0.apk` (`3.44 MB` / `3,611,960` bytes)
- **Signing**: APK Signature Scheme v2, RSA 2048-bit (signed with the project release keystore)
- **APK SHA-256**: `9B04D191A098BCFD31FC44088D711D4168CF7E4DD18E5D82EC555AFD7C88CE1D`
- **Verification**: `npm.cmd run lint`, `npm.cmd run build`, `apksigner verify`, `aapt2 dump badging`, and zip check (`0` nested APKs, `assets/public/logo.svg` present) all passed.
