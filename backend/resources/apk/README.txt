Place your Android .apk build file(s) in this directory (for example: kadai-kanakku.apk).

How it works:
- In development (`npm run dev`), the backend automatically detects the newest .apk file here and serves it at `/api/apk/download`.
- During production build (`npm run build` / `npm run deploy`), Vite copies the newest .apk file into `dist/client/apk/` so the Download APK button works in production as well.
