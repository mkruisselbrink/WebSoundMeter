// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for WebSoundMeter unit and integration tests. */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'web-sound-meter',
    include: ['src/**/*.test.ts', 'tests/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
  },
});
