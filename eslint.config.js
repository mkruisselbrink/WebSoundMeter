// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const GLOBAL_BANS = [
  {
    group: ['**/dsp.worker', '**/dsp.worker.js', '**/dsp.worker.ts'],
    message: 'Do not import dsp.worker directly; import types from dsp-worker-protocol.js instead.',
  },
  {
    group: ['**/app-shell', '**/app-shell.js', '**/app-shell.ts', '**/web-sound-meter-app*'],
    message: 'Only main.ts may import the root application shell.',
  },
  {
    group: ['**/capture-worklet', '**/capture-worklet.js', '**/capture-worklet.ts'],
    message:
      'Do not import capture-worklet directly; only the Vite ?worker&url asset import is allowed.',
  },
];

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

function withGlobalBans(patterns = [], options = {}) {
  return [
    ...GLOBAL_BANS.filter((ban) => {
      if (options.allowWorker && ban.group[0] === '**/dsp.worker') return false;
      if (options.allowAppShell && ban.group[0] === '**/app-shell') return false;
      return true;
    }),
    ...patterns,
  ];
}

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  consistentTypeImports: 'error',
  maxLines: 'warn',
  spdxFiles: [
    'main.ts',
    'src/**/*.{ts,js,mjs}',
    'tests/**/*.{ts,js,mjs}',
    'docs/scripts/**/*.{ts,js,mjs}',
    '*.config.{ts,js}',
  ],
  docCommentFiles: ['main.ts', 'src/**/*.ts'],
  extraConfigs: [
    // Global worker/shell import guardrails across non-test source files
    {
      files: ['src/**/*.ts'],
      ignores: ['**/*.test.ts', 'src/dsp/**'],
      rules: {
        'no-restricted-imports': ['error', { patterns: withGlobalBans() }],
      },
    },
    // Architectural DAG: Zero-DOM DSP, worklets, and domain layers must never import lit or UI
    {
      files: ['src/dsp/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: withGlobalBans(NO_UI_PATTERNS, { allowWorker: true }) },
        ],
      },
    },
    {
      files: ['src/audio/worklets/**/*.ts', 'src/domain/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: withGlobalBans(NO_UI_PATTERNS) }],
      },
    },
  ],
});
