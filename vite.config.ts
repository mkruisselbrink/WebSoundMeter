// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import {
  CROSS_ORIGIN_ISOLATION_HEADERS,
  sbusLocalDevPlugin,
  sbusPwaPlugin,
} from 'stagebus/pwa/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sbusLocalDevPlugin(),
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
  optimizeDeps: {
    entries: ['index.html'],
  },
  server: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
  },
  preview: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
  },
  worker: {
    format: 'es',
  },
});
