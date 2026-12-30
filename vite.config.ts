import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const DEV_WORKER_ENV_KEYS = [
  'SUPER_ADMIN_EMAIL',
  'SUPER_ADMIN_PASSWORD',
  'ADMIN_SESSION_SECRET',
  'UPSTASH_VECTOR_REST_URL',
  'UPSTASH_VECTOR_REST_TOKEN',
  'UPSTASH_VECTOR_NAMESPACE',
  'UPSTASH_VECTOR_REST_NAMESPACE',
  'ALLOWED_ORIGINS',
] as const;

function extractVersionFromApkFilename(filename: string): string | undefined {
  const match = filename.match(/v?(\d+\.\d+(?:\.\d+)?)/i);
  return match ? match[1] : undefined;
}

function readPackageVersion(rootDir: string): string | undefined {
  try {
    const pkgPath = path.resolve(rootDir, 'package.json');
    if (!fs.existsSync(pkgPath)) return undefined;
    const raw = fs.readFileSync(pkgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : undefined;
  } catch {
    return undefined;
  }
}

function findLatestApkInResources(rootDir: string): {
  filePath: string;
  filename: string;
  version?: string;
  sizeBytes: number;
  updatedAt: number;
} | null {
  const apkDir = path.resolve(rootDir, 'backend/resources/apk');
  if (!fs.existsSync(apkDir)) return null;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(apkDir, { withFileTypes: true });
  } catch {
    return null;
  }

  let latest: {
    filePath: string;
    filename: string;
    version?: string;
    sizeBytes: number;
    updatedAt: number;
  } | null = null;

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.apk')) continue;
    const fullPath = path.join(apkDir, entry.name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      if (!latest || stat.mtimeMs > latest.updatedAt) {
        latest = {
          filePath: fullPath,
          filename: entry.name,
          version: extractVersionFromApkFilename(entry.name) || readPackageVersion(rootDir),
          sizeBytes: stat.size,
          updatedAt: Math.round(stat.mtimeMs),
        };
      }
    } catch {
      // ignore unreadable entry
    }
  }

  return latest;
}

export default defineConfig(({ command }) => {
  // In local dev only (`vite`), bridge container/OS env vars into the Miniflare worker
  // when not already set in `.dev.vars`. Never inject secrets during `vite build`.
  const devFallbackVars: Record<string, string> = {};
  if (command === 'serve') {
    for (const key of DEV_WORKER_ENV_KEYS) {
      const val = process.env[key];
      if (typeof val === 'string' && val.length > 0) {
        devFallbackVars[key] = val;
      }
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'backend-resources-apk',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const reqPath = (req.url || '').split('?')[0];
            if (reqPath !== '/api/apk/info' && reqPath !== '/api/apk/download') {
              next();
              return;
            }

            const apk = findLatestApkInResources(__dirname);

            if (reqPath === '/api/apk/info') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              res.end(
                JSON.stringify(
                  apk
                    ? {
                        available: true,
                        filename: apk.filename,
                        version: apk.version,
                        sizeBytes: apk.sizeBytes,
                        updatedAt: apk.updatedAt,
                        downloadUrl: '/api/apk/download',
                      }
                    : { available: false }
                )
              );
              return;
            }

            if (!apk) {
              res.statusCode = 404;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(
                JSON.stringify({
                  error: 'No APK file found in backend/resources/apk/',
                })
              );
              return;
            }

            const safeFilename = apk.filename.replace(/["\\\r\n]/g, '_');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/vnd.android.package-archive');
            res.setHeader(
              'Content-Disposition',
              `attachment; filename="${safeFilename}"`
            );
            res.setHeader('Content-Length', String(apk.sizeBytes));
            res.setHeader('Cache-Control', 'no-store');
            const stream = fs.createReadStream(apk.filePath);
            stream.on('error', () => {
              if (!res.headersSent) {
                res.statusCode = 500;
                res.end('Failed to read APK file');
              } else {
                res.destroy();
              }
            });
            stream.pipe(res);
          });
        },
        apply: undefined,
        closeBundle(error?: Error): void {
          if (error || command !== 'build' || process.env.CAPACITOR_BUILD === '1') {
            return;
          }
          const apk = findLatestApkInResources(__dirname);
          for (const outRoot of [
            path.resolve(__dirname, 'dist/client'),
            path.resolve(__dirname, 'dist'),
          ]) {
            if (!fs.existsSync(outRoot)) continue;
            // Only write into dist if it's a client root (dist/client or dist with index.html)
            if (
              outRoot.endsWith('dist') &&
              !fs.existsSync(path.join(outRoot, 'index.html'))
            ) {
              continue;
            }
            const apkOutDir = path.join(outRoot, 'apk');
            fs.mkdirSync(apkOutDir, { recursive: true });

            if (apk) {
              fs.copyFileSync(apk.filePath, path.join(apkOutDir, apk.filename));
              fs.writeFileSync(
                path.join(apkOutDir, 'manifest.json'),
                JSON.stringify({
                  available: true,
                  filename: apk.filename,
                  version: apk.version,
                  sizeBytes: apk.sizeBytes,
                  updatedAt: apk.updatedAt,
                  downloadUrl: `/apk/${encodeURIComponent(apk.filename)}`,
                })
              );
            } else {
              fs.writeFileSync(
                path.join(apkOutDir, 'manifest.json'),
                JSON.stringify({ available: false })
              );
            }
          }
        },
      },
      cloudflare({
        inspectorPort: false,
        config:
          command === 'serve' && Object.keys(devFallbackVars).length > 0
            ? (workerConfig) => ({
                vars: {
                  ...devFallbackVars,
                  ...(workerConfig.vars ?? {}),
                },
              })
            : undefined,
      }),
      // Copies src/assets into dist/client so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          if (!fs.existsSync(srcAssets)) {
            return;
          }
          for (const target of [
            path.resolve(__dirname, 'dist/client/src/assets'),
            path.resolve(__dirname, 'dist/src/assets'),
          ]) {
            const parent = path.dirname(path.dirname(target));
            if (fs.existsSync(parent)) {
              fs.cpSync(srcAssets, target, { recursive: true, force: true });
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
