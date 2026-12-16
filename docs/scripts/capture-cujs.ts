// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Executes all WebSoundMeter domain Critical User Journey (CUJ) suites against the
 * production Vite preview bundle, capturing Retina PNG screenshots into
 * `docs/cujs/images/` (gitignored) and regenerating `docs/cujs/*.md` guides.
 *
 * Executed directly via Node native TypeScript:
 *   npm run build && npm run docs:cujs
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  collectDeclaredCujShots,
  createCujRunner,
  startVitePreviewServer,
} from 'stagebus/doc-tools';
import { runAudioIoJourneys } from './cuj-audio-io.ts';
import { runEqAndFrdJourneys } from './cuj-eq-and-frd.ts';
import { createWsmCujRunContext } from './cuj-helpers.ts';
import { runLiveShowJourneys } from './cuj-live-show.ts';
import { runPaTuningJourneys } from './cuj-pa-tuning.ts';
import {
  REPO_ROOT,
  WSM_CUJ_DOCS_DIR,
  WSM_CUJ_DOCS_OPTIONS,
  WSM_CUJ_IMAGES_DIR,
  WSM_CUJ_SUITES,
} from './cuj-registry.ts';

const WSM_CUJ_PORT = Number(process.env.WSM_CUJ_PORT || 5374);

function cleanExistingPngs(imagesDir: string): void {
  if (!fs.existsSync(imagesDir)) return;
  for (const file of fs.readdirSync(imagesDir)) {
    if (file.endsWith('.png')) {
      fs.unlinkSync(path.join(imagesDir, file));
    }
  }
}

export async function runAllCujSuites(): Promise<void> {
  const declaredShots = collectDeclaredCujShots(WSM_CUJ_SUITES);
  const totalJourneys = WSM_CUJ_SUITES.reduce((sum, s) => sum + s.journeys.length, 0);
  cleanExistingPngs(WSM_CUJ_IMAGES_DIR);

  console.log(
    `Starting Vite preview server for WebSoundMeter CUJs (${WSM_CUJ_SUITES.length} suites · ${totalJourneys} journeys · ${declaredShots.size} declared shots)...`,
  );
  const server = await startVitePreviewServer({
    cwd: REPO_ROOT,
    port: WSM_CUJ_PORT,
    label: 'WebSoundMeter CUJ',
  });

  const capturedShots = new Set<string>();
  try {
    const runner = createCujRunner({
      outDir: WSM_CUJ_IMAGES_DIR,
      baseUrl: server.url,
      suites: WSM_CUJ_SUITES,
      docsDir: WSM_CUJ_DOCS_DIR,
      docsOptions: WSM_CUJ_DOCS_OPTIONS,
      failOnPageError: true,
    });

    await runner.run(async (session) => {
      const ctx = createWsmCujRunContext({
        browser: session.browser,
        baseUrl: session.baseUrl,
        outDir: session.outDir,
        suites: WSM_CUJ_SUITES,
        capturedShots,
      });

      await runAudioIoJourneys(ctx);
      await runPaTuningJourneys(ctx);
      await runEqAndFrdJourneys(ctx);
      await runLiveShowJourneys(ctx);

      const missing = Array.from(declaredShots).filter((shot) => !capturedShots.has(shot));
      if (missing.length > 0) {
        throw new Error(
          `CUJ capture finished with ${missing.length} uncaptured declared shot(s): ${missing.join(', ')}`,
        );
      }
    });

    console.log(
      `Captured all ${capturedShots.size} Retina CUJ screenshots across ${totalJourneys} journeys (${WSM_CUJ_SUITES.length} domain suites) and updated docs/cujs/*.md.`,
    );
  } finally {
    server.stop();
  }
}

if (import.meta.main) {
  runAllCujSuites().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
