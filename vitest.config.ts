// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for WebSoundMeter unit and integration tests. */

import { createSbusVitestConfig } from 'stagebus/vitest';

export default createSbusVitestConfig({
  domIncludes: [
    'src/{features,shared-ui,charts}/**/*.test.ts',
    'src/app/web-sound-meter-app.test.ts',
  ],
  nodeIncludes: ['src/**/*.test.ts', 'tests/*.test.ts', 'tests/integration/**/*.test.ts'],
});
