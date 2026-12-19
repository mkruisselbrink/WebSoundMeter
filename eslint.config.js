// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const NO_UI_PACKAGES = [
  { pattern: 'lit', message: 'Non-UI modules must not import lit.' },
  { pattern: 'lit/', message: 'Non-UI modules must not import lit.' },
  {
    pattern: 'stagebus/ui',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/ui/',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/audio-ui',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/audio-ui/',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/charts',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/charts/',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/canvas',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/canvas/',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/define/',
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
];

const BARREL_PACKAGES = [
  {
    pattern: 'stagebus/ui',
    message: 'Import specific stagebus/ui/* subpaths instead of the stagebus/ui barrel.',
  },
  {
    pattern: 'stagebus/ui/all',
    message:
      'Import specific stagebus/ui/* or stagebus/define/* subpaths instead of stagebus/ui/all.',
  },
  {
    pattern: 'stagebus/audio-ui',
    message:
      'Import specific stagebus/audio-ui/* subpaths instead of the stagebus/audio-ui barrel.',
  },
  {
    pattern: 'stagebus/audio-ui/all',
    message:
      'Import specific stagebus/audio-ui/* or stagebus/define/* subpaths instead of stagebus/audio-ui/all.',
  },
];

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  rootDir: import.meta.dirname,
  consistentTypeImports: 'error',
  maxLines: { level: 'error', max: 500, skipBlankLines: true, skipComments: true },
  spdxFiles: [
    'src/**/*.{ts,js,mjs}',
    'tests/**/*.{ts,js,mjs}',
    'docs/scripts/**/*.{ts,js,mjs}',
    '*.config.{ts,js}',
  ],
  docCommentFiles: ['src/**/*.ts'],
  disallowDynamicImports: {
    files: ['src/**/*.ts'],
    allowFiles: ['src/app/web-sound-meter-app.ts', 'src/features/tuning/wsm-tuning-sidebar.ts'],
    allowMetaUrlFiles: ['src/audio/audio-engine-worker-bridge.ts'],
  },
  noDomGlobals: {
    files: ['src/domain/**/*.ts', 'src/dsp/**/*.ts'],
    workerFiles: ['src/threads/**/*.ts'],
    ignores: ['**/*.test.ts'],
  },
  bannedFilenamePatterns: true,
  boundaries: [
    {
      from: ['src/', 'tests/'],
      disallowPackages: BARREL_PACKAGES,
    },
    {
      from: ['src/'],
      exceptFrom: ['src/threads/', 'src/audio/audio-engine-worker-bridge.ts', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/threads/dsp.worker',
          message:
            'Do not import dsp.worker directly; import types from dsp-worker-protocol.js instead.',
        },
      ],
    },
    {
      from: ['src/'],
      exceptFrom: ['src/threads/', 'src/audio/hardware-audio-router.ts', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/threads/capture.worklet',
          message:
            'Do not import capture.worklet directly; only the Vite ?worker&url asset import in hardware-audio-router.ts is allowed.',
        },
      ],
    },
    {
      from: ['src/'],
      exceptFrom: ['src/main.ts', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/app/web-sound-meter-app',
          message: 'Only src/main.ts may import web-sound-meter-app.',
        },
      ],
    },
    {
      from: ['src/'],
      exceptFrom: ['src/app/', 'src/features/', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/features/',
          message: 'Only src/app/** may import feature modules.',
        },
      ],
    },
    {
      from: ['src/features/'],
      exceptFrom: ['**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/app/',
          message:
            'Feature modules must not import src/app/**; receive state via properties/events.',
        },
      ],
      isolateSiblings: {
        root: 'src/features',
        message:
          'Feature folders under src/features/ must not import sibling features directly; extract shared UI to src/shared-ui/.',
      },
    },
    {
      from: ['src/shared-ui/', 'src/features/'],
      exceptFrom: ['**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/audio/',
          message:
            'Shared UI and feature modules must not import src/audio/**; use controller-contracts.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'Shared UI and feature modules must not import src/persistence/**; use domain models or controller-contracts.',
        },
        {
          prefix: 'src/state/',
          message:
            'Shared UI and feature modules must not import src/state/**; use controller-contracts.',
        },
      ],
    },
    {
      from: ['src/shared-ui/', 'src/charts/'],
      exceptFrom: ['**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/app/',
          message: 'Shared UI and charts must not import src/app/**.',
        },
      ],
    },
    {
      from: ['src/state/', 'src/persistence/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: NO_UI_PACKAGES,
      disallowResolved: [
        {
          prefix: 'src/app/',
          message: 'State and persistence layers must not import UI or chart modules.',
        },
        {
          prefix: 'src/shared-ui/',
          message: 'State and persistence layers must not import UI or chart modules.',
        },
        {
          prefix: 'src/charts/',
          message: 'State and persistence layers must not import UI or chart modules.',
        },
      ],
    },
    {
      from: ['src/persistence/'],
      exceptFrom: ['**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/audio/',
          message: 'Persistence layer must not import src/audio/**.',
        },
      ],
    },
    {
      from: ['src/audio/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: NO_UI_PACKAGES,
      disallowResolved: [
        {
          prefix: 'src/app/',
          message: 'Audio layer must not import UI, state, or persistence modules.',
        },
        {
          prefix: 'src/shared-ui/',
          message: 'Audio layer must not import UI, state, or persistence modules.',
        },
        {
          prefix: 'src/charts/',
          message: 'Audio layer must not import UI, state, or persistence modules.',
        },
        {
          prefix: 'src/state/',
          message: 'Audio layer must not import UI, state, or persistence modules.',
        },
        {
          prefix: 'src/persistence/',
          message: 'Audio layer must not import UI, state, or persistence modules.',
        },
      ],
    },
    {
      from: ['src/dsp/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: NO_UI_PACKAGES,
      disallowResolved: [
        {
          prefix: 'src/state/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/audio/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/app/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/shared-ui/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/charts/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
        {
          prefix: 'src/threads/',
          message:
            'DSP layer must remain pure and isolated from state, persistence, audio, threads, and UI.',
        },
      ],
    },
    {
      from: ['src/threads/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: NO_UI_PACKAGES,
      disallowResolved: [
        {
          prefix: 'src/state/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
        {
          prefix: 'src/audio/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
        {
          prefix: 'src/app/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
        {
          prefix: 'src/shared-ui/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
        {
          prefix: 'src/charts/',
          message:
            'Thread entrypoints must not import state, persistence, audio, app, or UI modules.',
        },
      ],
    },
    {
      from: ['src/domain/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: [
        ...NO_UI_PACKAGES,
        {
          pattern: 'stagebus/state',
          message: 'Domain layer must remain pure and free of stagebus/state.',
        },
        {
          pattern: 'stagebus/state/',
          message: 'Domain layer must remain pure and free of stagebus/state.',
        },
      ],
      disallowResolved: [
        {
          prefix: 'src/dsp/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, dsp, threads, charts, and UI.',
        },
        {
          prefix: 'src/state/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/audio/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/app/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/shared-ui/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/charts/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
        {
          prefix: 'src/threads/',
          message:
            'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
        },
      ],
    },
  ],
});
