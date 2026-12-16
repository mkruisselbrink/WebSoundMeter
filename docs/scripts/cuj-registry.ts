// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Canonical registry of all WebSoundMeter domain CUJ suites and shared Markdown
 * documentation rendering options.
 */

import path from 'node:path';
import type { CujDomainSuiteDoc, RenderCujDocsOptions } from 'stagebus/doc-tools';
import { CUJ_SUITE_DOC as AUDIO_IO_DOC } from './cuj-audio-io.ts';
import { CUJ_SUITE_DOC as EQ_AND_FRD_DOC } from './cuj-eq-and-frd.ts';
import { CUJ_SUITE_DOC as LIVE_SHOW_DOC } from './cuj-live-show.ts';
import { CUJ_SUITE_DOC as PA_TUNING_DOC } from './cuj-pa-tuning.ts';

export const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
export const WSM_CUJ_DOCS_DIR = path.join(REPO_ROOT, 'docs', 'cujs');
export const WSM_CUJ_IMAGES_DIR = path.join(WSM_CUJ_DOCS_DIR, 'images');

export const WSM_CUJ_SUITES: readonly CujDomainSuiteDoc[] = [
  AUDIO_IO_DOC,
  PA_TUNING_DOC,
  EQ_AND_FRD_DOC,
  LIVE_SHOW_DOC,
];

export const WSM_CUJ_DOC_FILES: readonly string[] = WSM_CUJ_SUITES.map(
  (suite) => `docs/cujs/${suite.slug}.md`,
);

export const WSM_CUJ_DOCS_OPTIONS: RenderCujDocsOptions = {
  appName: 'WebSoundMeter',
  runCommand: 'npm run build && npm run docs:cujs',
  renderCommand: 'npm run docs:cujs:render',
  imagesRelDir: 'images',
  repoRootRelPrefix: '../..',
  nonVisualCoverageNote:
    'DSP math, FFT/transfer-function averaging, weighting filters, ring-buffer wrap-around, SPL compliance logging, and IndexedDB persistence are additionally covered by Vitest unit/integration tests (`npm test`) and Playwright E2E specs (`npm run test:e2e`).',
};
