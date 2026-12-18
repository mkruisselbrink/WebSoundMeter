// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for WebSoundMeter unit and integration tests. */

import { createSbusVitestConfig } from 'stagebus/vitest';

export default createSbusVitestConfig({
  domIncludes: ['src/{ui,charts,shared-ui}/**/*.test.ts'],
  nodeIncludes: ['src/**/*.test.ts', 'tests/*.test.ts', 'tests/integration/**/*.test.ts'],
});
