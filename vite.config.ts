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
