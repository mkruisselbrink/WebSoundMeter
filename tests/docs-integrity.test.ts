// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import path from 'node:path';
import {
  collectDeclaredCujShots,
  validateDocImagesAcrossFiles,
  validateDocsIntegrity,
  verifyCujDocsInSync,
} from 'stagebus/doc-tools';
import { describe, expect, it } from 'vitest';
import {
  WSM_CUJ_DOCS_DIR,
  WSM_CUJ_DOCS_OPTIONS,
  WSM_CUJ_DOC_FILES,
  WSM_CUJ_IMAGES_DIR,
  WSM_CUJ_SUITES,
} from '../docs/scripts/cuj-registry.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

describe('Documentation & PWA manifest integrity', () => {
  it('resolves all tracked Markdown links/images and manifest.webmanifest assets', () => {
    const issues = validateDocsIntegrity({
      rootDir: REPO_ROOT,
      markdownDirs: ['docs'],
      markdownFiles: ['README.md', 'AGENTS.md', 'docs/cujs/README.md'],
      ignoreDirs: ['node_modules', 'dist', '.git', 'coverage', 'cujs'],
      manifestPath: 'public/manifest.webmanifest',
      validateAnchors: true,
    });
    expect(issues).toEqual([]);
  });

  it('keeps generated docs/cujs/*.md guides in sync with co-located CUJ specs', () => {
    const drift = verifyCujDocsInSync(WSM_CUJ_SUITES, WSM_CUJ_DOCS_DIR, WSM_CUJ_DOCS_OPTIONS);
    expect(drift).toEqual([]);
  });

  it('validates all locally generated CUJ screenshots with zero orphans', () => {
    if (!fs.existsSync(WSM_CUJ_IMAGES_DIR)) {
      return;
    }
    const declaredShotCount = collectDeclaredCujShots(WSM_CUJ_SUITES).size;
    const issues = validateDocImagesAcrossFiles({
      rootDir: REPO_ROOT,
      docFiles: WSM_CUJ_DOC_FILES,
      imagesDir: 'docs/cujs/images',
      minImages: declaredShotCount,
      validatePngHeader: true,
      minWidth: 320,
      minHeight: 200,
    });
    expect(issues).toEqual([]);
  });
});
