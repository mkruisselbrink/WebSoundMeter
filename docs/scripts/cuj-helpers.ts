// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Playwright CUJ runner helpers and deterministic synthetic fixtures
 * (.cal microphone calibration and predicted .frd) for WebSoundMeter CUJ suites.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Browser } from '@playwright/test';
import {
  createCujRunner,
  type CujDomainSuiteDoc,
  type CujSession,
  type CujViewportConfig,
  type CujViewportPreset,
} from 'stagebus/doc-tools';

/** Shared execution context passed into every domain CUJ runner. */
export interface WsmCujRunContext {
  readonly browser: Browser;
  readonly baseUrl: string;
  readonly outDir: string;
  readonly suites: readonly CujDomainSuiteDoc[];
  /**
   * Executes a journey (or sub-journey) in a fresh isolated Retina Playwright context
   * sharing `browser`, validating every `snap()` against `suites` with fail-fast
   * `pageerror` detection.
   */
  readonly runIsolated: <T>(
    fn: (session: CujSession) => Promise<T>,
    viewport?: CujViewportPreset | CujViewportConfig,
  ) => Promise<T>;
}

/** Creates an isolated-session runner that records every captured shot basename. */
export function createWsmCujRunContext(params: {
  readonly browser: Browser;
  readonly baseUrl: string;
  readonly outDir: string;
  readonly suites: readonly CujDomainSuiteDoc[];
  readonly capturedShots: Set<string>;
}): WsmCujRunContext {
  const { browser, baseUrl, outDir, suites, capturedShots } = params;
  return {
    browser,
    baseUrl,
    outDir,
    suites,
    async runIsolated<T>(
      fn: (session: CujSession) => Promise<T>,
      viewport?: CujViewportPreset | CujViewportConfig,
    ): Promise<T> {
      const runner = createCujRunner({
        browser,
        baseUrl,
        outDir,
        suites,
        viewport,
        settleMs: 240,
        failOnPageError: true,
      });
      const { result } = await runner.run(async (session) => {
        const trackedSession: CujSession = {
          ...session,
          snap: async (name: string) => {
            const outPath = await session.snap(name);
            capturedShots.add(name.endsWith('.png') ? name.slice(0, -4) : name);
            return outPath;
          },
          snapFull: async (name: string) => {
            const outPath = await session.snapFull(name);
            capturedShots.add(name.endsWith('.png') ? name.slice(0, -4) : name);
            return outPath;
          },
        };
        return fn(trackedSession);
      });
      return result;
    },
  };
}

/** Deterministic 3-column measurement microphone calibration curve (.cal). */
export const SAMPLE_MIC_CALIBRATION = [
  '* Measurement Mic Calibration — Serial #8412 (94.0 dB @ 1 kHz)',
  '20.0 -1.80 18.0',
  '31.5 -0.75 9.2',
  '63.0 -0.20 3.5',
  '125.0 -0.05 1.2',
  '250.0 0.00 0.4',
  '500.0 0.00 0.0',
  '1000.0 0.00 0.0',
  '2000.0 0.15 -0.8',
  '4000.0 0.45 -2.1',
  '8000.0 1.25 -5.4',
  '12000.0 1.85 -9.0',
  '16000.0 0.90 -14.2',
  '20000.0 -1.40 -21.0',
].join('\n');

/** Writes a deterministic synthetic absolute-SPL predicted `.frd` file into `tmpDir`. */
export function writeSyntheticPredictedFrd(tmpDir: string): string {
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
