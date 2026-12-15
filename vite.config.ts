// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import path from 'node:path';
import { CROSS_ORIGIN_ISOLATION_HEADERS, sbusPwaPlugin } from 'stagebus/pwa/vite';
import { defineConfig, type Alias } from 'vite';

const localStagebus = process.env.LOCAL_STAGEBUS ? path.resolve(process.env.LOCAL_STAGEBUS) : null;

const stagebusAliases: Alias[] = localStagebus
  ? [
      {
        find: 'stagebus/pwa/client',
        replacement: path.join(localStagebus, 'src/pwa/register-sw.ts'),
      },
      {
        find: 'stagebus/pwa/sw',
        replacement: path.join(localStagebus, 'src/pwa/sw-core.ts'),
      },
      {
        find: 'stagebus/pwa/vite',
        replacement: path.join(localStagebus, 'src/pwa/vite-pwa-plugin.ts'),
      },
      {
        find: 'stagebus/pwa/wco',
        replacement: path.join(localStagebus, 'src/pwa/wco.ts'),
      },
      {
        find: 'stagebus/doc-tools/e2e-coverage-fixture',
        replacement: path.join(localStagebus, 'src/doc-tools/e2e-coverage-fixture.ts'),
      },
      {
        find: /^stagebus\/([^/]+)$/,
        replacement: path.join(localStagebus, 'src/$1/index.ts'),
      },
    ]
  : [];

export default defineConfig({
  plugins: [
    sbusPwaPlugin({
      cachePrefix: 'wsm-precache-',
      cacheVersion: 'v3',
      crossOriginIsolation: true,
      staticPaths: [
        '/index.html',
        '/manifest.webmanifest',
        '/icons/icon.svg',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/screenshots/01-pa-tuning-and-transfer-function.png',
        '/screenshots/02-virtual-eq-and-spatial-average.png',
        '/screenshots/03-live-show-spl-and-feedback.png',
        '/screenshots/04-mobile-live-show-deck.png',
      ],
    }),
  ],
  resolve: {
    alias: stagebusAliases,
    dedupe: ['lit'],
  },
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
    ...(localStagebus ? { fs: { allow: ['.', localStagebus] } } : {}),
  },
  preview: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
  },
  worker: {
    format: 'es',
  },
});
