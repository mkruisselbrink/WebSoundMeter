// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Regenerates all Retina (2x DPR) documentation and tutorial screenshots directly from
 * `<!-- screenshot ... -->` YAML metadata blocks embedded in Markdown files across
 * `docs/user-guide.md` and `docs/tutorials/*.md`, then downscales clean PWA manifest carousels.
 *
 * Executed directly via Node 26 native TypeScript:
 *   npm run docs:screenshots
 */

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import {
  createSceneCapturer,
  parseAllMarkdownScreenshotSpecs,
  syncPwaManifestScreenshots,
  type ManifestScreenshotGroup,
} from 'stagebus/doc-tools';
import { TUTORIAL_SCENE_IDS, captureTutorialScenes } from './tutorial-scenes.ts';
import { WSM_GUIDE_SCENE_IDS, captureWsmGuideScenes } from './wsm-guide-scenes.ts';

export const ALL_REGISTERED_SCENE_IDS: ReadonlySet<string> = new Set([
  ...WSM_GUIDE_SCENE_IDS,
  ...TUTORIAL_SCENE_IDS,
]);

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const WSM_PORT = Number(process.env.WSM_SCREENSHOT_PORT || 5373);

const WSM_MANIFEST_GROUPS: readonly ManifestScreenshotGroup[] = [
  {
    outRelDir: 'public/screenshots',
    entries: [
      {
        sourceRelPath: 'docs/images/01-pa-tuning-and-transfer-function.png',
        destFileName: '01-pa-tuning-and-transfer-function.png',
      },
      {
        sourceRelPath: 'docs/images/03-virtual-eq-and-crossovers.png',
        destFileName: '02-virtual-eq-and-spatial-average.png',
      },
      {
        sourceRelPath: 'docs/images/05-live-show-spl-and-feedback.png',
        destFileName: '03-live-show-spl-and-feedback.png',
      },
      {
        sourceRelPath: 'docs/images/07-mobile-show-handheld.png',
        destFileName: '04-mobile-live-show-deck.png',
        width: 390,
        height: 844,
      },
    ],
  },
];

function startPreviewServer(port: number): Promise<ChildProcess> {
  const viteBin = path.join(REPO_ROOT, 'node_modules/.bin/vite');
  const proc = spawn(
    process.execPath,
    [viteBin, 'preview', '--port', String(port), '--strictPort'],
    {
      cwd: REPO_ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  return new Promise((resolve, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Timed out starting WebSoundMeter preview on port ${port}: ${stderrBuf}`));
    }, 15000);

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes(String(port))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString();
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        clearTimeout(timer);
        reject(new Error(`WebSoundMeter preview exited early (${code}): ${stderrBuf}`));
      }
    });
  });
}

function cleanGeneratedPngDirs(repoRoot: string): void {
  const dirs = [path.join(repoRoot, 'docs/images'), path.join(repoRoot, 'docs/tutorials/images')];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.png')) {
        fs.unlinkSync(path.join(dir, file));
      }
    }
  }
}

function writeSyntheticPredictedFrd(tmpDir: string): string {
  const frdPath = path.join(tmpDir, 'foh-mix-position-predicted.frd');
  const lines = ['* Synthetic FOH Mix Position Predicted Response (.FRD)'];
  for (let i = 0; i <= 120; i++) {
    const freq = 20 * Math.pow(1000, i / 120);
    const lowRolloff = freq < 45 ? -18 * Math.log2(45 / freq) : 0;
    const hfShelf = freq > 12000 ? -3.5 * Math.log2(freq / 12000) : 0;
    const splDb = 98.0 + lowRolloff + hfShelf;
    const phaseDeg = -((Math.log2(freq / 1000) * 18) % 180);
    lines.push(`${freq.toFixed(2)} ${splDb.toFixed(2)} ${phaseDeg.toFixed(2)}`);
  }
  fs.writeFileSync(frdPath, `${lines.join('\n')}\n`, 'utf8');
  return frdPath;
}

export async function runScreenshotGeneration(): Promise<void> {
  const specs = parseAllMarkdownScreenshotSpecs(REPO_ROOT, { includeDirs: ['docs'] });
  const specScenes = new Set(specs.map((s) => s.scene).filter((s): s is string => Boolean(s)));
  for (const s of specScenes) {
    if (!ALL_REGISTERED_SCENE_IDS.has(s)) {
      throw new Error(`Unknown scene "${s}" in Markdown <!-- screenshot --> spec`);
    }
  }
  console.log(`Parsed and verified ${specs.length} Markdown <!-- screenshot --> specs.`);
  const capturer = createSceneCapturer(specs);

  cleanGeneratedPngDirs(REPO_ROOT);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wsm-screenshots-'));
  const exportedFrdPath = writeSyntheticPredictedFrd(tmpDir);
  console.log('Starting Vite preview server for WebSoundMeter...');
  const wsmServer = await startPreviewServer(WSM_PORT);
  const wsmUrl = `http://localhost:${WSM_PORT}`;

  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({ headless: true });

    await captureWsmGuideScenes({
      browser,
      wsmUrl,
      exportedFrdPath,
      capturer,
    });

    await captureTutorialScenes({
      browser,
      wsmUrl,
      exportedFrdPath,
      capturer,
    });

    capturer.assertAllCaptured();
    await syncPwaManifestScreenshots(browser, REPO_ROOT, WSM_MANIFEST_GROUPS);

    console.log(
      `Successfully generated all ${specs.length} Retina documentation & tutorial screenshots.`,
    );
  } finally {
    if (browser) {
      await browser.close();
    }
    wsmServer.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  runScreenshotGeneration().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
