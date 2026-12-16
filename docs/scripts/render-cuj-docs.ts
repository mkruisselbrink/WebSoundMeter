// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Re-renders `docs/cujs/README.md` and all per-domain `docs/cujs/<slug>.md` guides
 * directly from the co-located `CUJ_SUITE_DOC` specifications without launching Playwright.
 *
 * Executed directly via Node native TypeScript:
 *   npm run docs:cujs:render
 */

import { collectDeclaredCujShots, writeCujDocs } from 'stagebus/doc-tools';
import { WSM_CUJ_DOCS_DIR, WSM_CUJ_DOCS_OPTIONS, WSM_CUJ_SUITES } from './cuj-registry.ts';

export function renderWsmCujDocs(): void {
  writeCujDocs(WSM_CUJ_SUITES, WSM_CUJ_DOCS_DIR, WSM_CUJ_DOCS_OPTIONS);
  const totalJourneys = WSM_CUJ_SUITES.reduce((sum, s) => sum + s.journeys.length, 0);
  const totalShots = collectDeclaredCujShots(WSM_CUJ_SUITES).size;
  console.log(
    `Rendered ${WSM_CUJ_SUITES.length} domain CUJ guides (${totalJourneys} journeys · ${totalShots} declared shots) into docs/cujs/.`,
  );
}

if (import.meta.main) {
  renderWsmCujDocs();
}
