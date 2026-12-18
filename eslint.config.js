// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const WORKER_BANS = [
  {
    group: ['**/threads/dsp.worker', '**/threads/dsp.worker.js', '**/threads/dsp.worker.ts'],
    message: 'Do not import dsp.worker directly; import types from dsp-worker-protocol.js instead.',
  },
  {
    group: [
      '**/threads/capture.worklet',
      '**/threads/capture.worklet.js',
      '**/threads/capture.worklet.ts',
    ],
    message:
      'Do not import capture.worklet directly; only the Vite ?worker&url asset import in hardware-audio-router.ts is allowed.',
  },
];

const APP_SHELL_BAN = {
  group: ['**/web-sound-meter-app', '**/web-sound-meter-app.js', '**/web-sound-meter-app.ts'],
  message: 'Only src/main.ts may import web-sound-meter-app.',
};

const FEATURES_OUTER_BAN = {
  group: ['**/features/**'],
  message: 'Only src/app/** may import feature modules.',
};

const NO_UI_PATTERNS = [
  { group: ['lit', 'lit/*'], message: 'Non-UI modules must not import lit.' },
  {
    group: [
      'stagebus/ui',
      'stagebus/ui/*',
      'stagebus/audio-ui',
      'stagebus/audio-ui/*',
      'stagebus/charts',
      'stagebus/canvas',
      'stagebus/define/*',
    ],
    message: 'Non-UI modules must not import UI, chart, or canvas subpaths.',
  },
];

const BARREL_BANS = [
  {
    regex: '^stagebus/(?:ui|audio-ui)$',
    message:
      'Import specific stagebus/ui/* or stagebus/audio-ui/* subpaths instead of barrel entrypoints.',
  },
];

const FEATURE_NAMES = ['topbar', 'tuning', 'show', 'mixer-watch'];

function withGlobalBans(
  patterns = [],
  options = { allowWorker: false, allowAppShell: false, allowFeatures: false },
) {
  return [
    ...(options.allowWorker ? [] : WORKER_BANS),
    ...(options.allowAppShell ? [] : [APP_SHELL_BAN]),
    ...(options.allowFeatures ? [] : [FEATURES_OUTER_BAN]),
    ...BARREL_BANS,
    ...patterns,
  ];
}

function featureSiblingBans(selfFeature) {
  const others = FEATURE_NAMES.filter((name) => name !== selfFeature);
  return [
    {
      group: ['**/app/**'],
      message: 'Feature modules must not import src/app/**; receive state via properties/events.',
    },
    {
      group: others.flatMap((name) => [
        `../${name}/**`,
        `../../${name}/**`,
        `../../../${name}/**`,
        `**/${name}/**`,
      ]),
      message: `Feature '${selfFeature}' must not import sibling features directly; extract shared UI to src/shared-ui/.`,
    },
  ];
}

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  consistentTypeImports: 'error',
  maxLines: { level: 'error', max: 500, skipBlankLines: true, skipComments: true },
  spdxFiles: [
    'src/**/*.{ts,js,mjs}',
    'tests/**/*.{ts,js,mjs}',
    'docs/scripts/**/*.{ts,js,mjs}',
    '*.config.{ts,js}',
  ],
  docCommentFiles: ['src/**/*.ts'],
  extraConfigs: [
    {
      files: ['src/main.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: withGlobalBans([], { allowAppShell: true }) },
        ],
      },
    },
    {
      files: ['src/app/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: withGlobalBans([], { allowFeatures: true }) },
        ],
      },
    },
    ...FEATURE_NAMES.map((name) => ({
      files: [`src/features/${name}/**/*.ts`],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: withGlobalBans(featureSiblingBans(name), { allowFeatures: true }) },
        ],
      },
    })),
    {
      files: ['src/shared-ui/**/*.ts', 'src/charts/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans([
              { group: ['**/app/**'], message: 'Shared UI and charts must not import src/app/**.' },
            ]),
          },
        ],
      },
    },
    {
      files: ['src/state/**/*.ts', 'src/persistence/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans([
              ...NO_UI_PATTERNS,
              {
                group: ['**/app/**', '**/shared-ui/**', '**/charts/**'],
                message: 'State and persistence layers must not import UI or chart modules.',
              },
            ]),
          },
        ],
      },
    },
    {
      files: ['src/audio/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans([
              ...NO_UI_PATTERNS,
              {
                group: ['**/app/**', '**/shared-ui/**'],
                message: 'Audio layer must not import UI or app modules.',
              },
            ]),
          },
        ],
      },
    },
    {
      files: ['src/dsp/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans([
              ...NO_UI_PATTERNS,
              {
                group: [
                  '**/state/**',
                  '**/persistence/**',
                  '**/app/**',
                  '**/shared-ui/**',
                  '**/threads/**',
                ],
                message:
                  'DSP layer must remain pure and isolated from state, persistence, threads, and UI.',
              },
            ]),
          },
        ],
      },
    },
    {
      files: ['src/threads/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans(
              [
                ...NO_UI_PATTERNS,
                {
                  group: ['**/state/**', '**/persistence/**', '**/app/**', '**/shared-ui/**'],
                  message:
                    'Thread entrypoints must not import state, persistence, app, or UI modules.',
                },
              ],
              { allowWorker: true },
            ),
          },
        ],
      },
    },
    {
      files: ['src/domain/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: withGlobalBans([
              ...NO_UI_PATTERNS,
              {
                group: [
                  'stagebus/state',
                  '**/state/**',
                  '**/persistence/**',
                  '**/audio/**',
                  '**/app/**',
                  '**/shared-ui/**',
                  '**/charts/**',
                  '**/threads/**',
                ],
                message:
                  'Domain layer must remain pure and free of IO, state, audio, threads, charts, and UI.',
              },
            ]),
          },
        ],
      },
    },
  ],
});
