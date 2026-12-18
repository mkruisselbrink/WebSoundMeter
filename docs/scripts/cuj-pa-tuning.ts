// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * PA Time Alignment, Sub/Top Crossover Diagnostics, Coherence Blanking, ETC Reflections
 * & Multi-Mic Spatial Power Average Critical User Journeys (CUJ-3 – CUJ-4).
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc } from 'stagebus/doc-tools';
import { WsmPageDriver } from '../../tests/e2e/wsm-page-driver.ts';
import type { WsmCujRunContext } from './cuj-helpers.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'pa-tuning',
  title: 'PA Time Alignment & Multi-Mic Spatial Averaging',
  summary:
    'Verifies impulse-response delay estimation, phase unwrapping, Sub/Top crossover diagnostics, coherence hard-cutoff blanking, Linear vs. ETC dB impulse reflections, simultaneous multi-mic live slots, N-input Power Average (RMS) Math Unions, Undo/Redo, and reload persistence.',
  scriptPath: 'docs/scripts/cuj-pa-tuning.ts',
  journeys: [
    {
      id: 'CUJ-3',
      title:
        'PA Time Alignment, Sub/Top Crossover Diagnostics, Coherence Blanking & ETC Reflections',
      routes: '`/?` (Tuning Mode · `pa-triple` & `tf-dual`)',
      steps: [
        'Load unaligned `flat-delayed` (`10.0 ms`, `Ref Delay = 0 ms`) showing wrapped phase and `~10.0 ms` deconvolved `Est Delay`.',
        'Click `Find & Apply Delay` (`D`) unwrapping phase flat and centering impulse at `0.0 ms`; capture and rename `"FOH Flat Baseline"`.',
        'Switch to `sub-top-misaligned` (`Smoothing: Off`) revealing the `100 Hz` LR24 crossover cancellation notch and `+5.0 ms` sub arrival.',
        'Switch to `noisy-crowd`, compare the `Coherence` panel before and after enabling `Hard Cutoff` (`γ² ≥ 50%`) blanking.',
        'Switch to `tf-dual` (`Impulse Linear` + `Impulse ETC dB`) on `comb-filtering` exposing early reflections.',
      ],
      shots: [
        {
          shot: 'cuj03-unaligned-wrapped-phase',
          caption:
            'Unaligned `10.0 ms` delay showing wrapped transfer-function phase and `Est Delay`',
        },
        {
          shot: 'cuj03-aligned-baseline-captured',
          caption:
            'Locked `10.0 ms` delay unwrapping phase flat alongside captured FOH Flat Baseline',
        },
        {
          shot: 'cuj03-chart-hover-readout',
          caption: 'Active chart hover crosshair and frequency/magnitude readout badge',
        },
        {
          shot: 'cuj03-sub-top-crossover-notch',
          caption:
            'Misaligned `100 Hz` LR24 Sub+Top crossover notch and secondary sub impulse peak',
        },
        {
          shot: 'cuj03-noisy-coherence-panel',
          caption: 'Noisy crowd coherence trace before cutoff blanking',
        },
        {
          shot: 'cuj03-coherence-hard-cutoff',
          caption: 'Hard Cutoff (`γ² ≥ 50%`) blanking low-coherence noise bands cleanly',
        },
        {
          shot: 'cuj03-impulse-linear-and-etc-db',
          caption: '`tf-dual` Impulse Linear and ETC dB early-reflection diagnostics',
        },
      ],
    },
    {
      id: 'CUJ-4',
      title: 'Multi-Mic Simultaneous Live Slots & N-Input Spatial Power Average (`Math Union`)',
      routes: '`/?layout=tf-dual` (Tuning Mode · Multi-Slot + Math Union)',
      steps: [
        'Add 3 simultaneous live slots (`pa-room-modes`, `comb-filtering`, `flat-delayed`), align each independently, and toggle one hidden.',
        'Create a `Power Average (RMS)` Math Union across all 3 mics, exercise Undo/Redo, and verify URL (`?layout=tf-dual`) + IndexedDB reload persistence.',
      ],
      shots: [
        {
          shot: 'cuj04-three-live-mics-sidebar',
          caption:
            'Three simultaneous live measurement slots with independent alignment and visibility',
        },
        {
          shot: 'cuj04-math-union-power-avg',
          caption: 'N-input Power Average (RMS) Math Union combining all 3 live mics',
        },
        {
          shot: 'cuj04-reloaded-persisted-state',
          caption:
            'Reloaded session preserving `?layout=tf-dual`, all 3 live slots, and Math Union',
        },
      ],
    },
  ],
};

export async function runPaTuningJourneys(ctx: WsmCujRunContext): Promise<void> {
  console.log('Running CUJ suite: pa-tuning (CUJ-3 – CUJ-4)...');

  // CUJ-3: PA Time Alignment, Sub/Top Crossover Diagnostics, Coherence Blanking & ETC Reflections
  await ctx.runIsolated(async (session) => {
    const { baseUrl, snap } = session;
    const wsm = new WsmPageDriver(session.page);
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    // 1. Unaligned flat-delayed (10.0 ms, Ref Delay = 0 ms)
    await wsm.selectLayout('pa-triple');
    await wsm.selectLiveSlotPreset('flat-delayed');
    await wsm.setReferenceDelayMs(0);
    await wsm.waitForFrames(14);
    await expect(wsm.byTestId('estimated-delay-ms')).toContainText('10.', { timeout: 5000 });
    await snap('cuj03-unaligned-wrapped-phase');

    // 2. Find & Apply Delay -> flat phase + capture "FOH Flat Baseline"
    await wsm.applyAutoDelay();
    const lockedDelay = Number(await wsm.byTestId('input-ref-delay-ms').inputValue());
    expect(lockedDelay).toBeCloseTo(10.0, 1);
    await wsm.waitForFrames(14);
    await wsm.captureStoredTrace('FOH Flat Baseline');
    await wsm.app.locator('[data-testid^="source-item-live-"]').first().click();
    await wsm.waitForFrames(6);
    await snap('cuj03-aligned-baseline-captured');

    // 2b. Hover Magnitude chart to capture active crosshair & readout badge
    const magCanvas = wsm.chartPanel(0).locator('canvas').first();
    const box = await magCanvas.boundingBox();
    expect(box).not.toBeNull();
    await session.page.mouse.move(box!.x + box!.width * 0.55, box!.y + box!.height * 0.45);
    await wsm.waitForFrames(4);
    await snap('cuj03-chart-hover-readout');
    await session.page.mouse.move(0, 0);

    // 3. Sub+Top Misaligned (Smoothing: Off)
    await wsm.setSourceVisibilityByName('FOH Flat Baseline', false);
    await wsm.setOctaveSmoothing('off');
    await wsm.selectLiveSlotPreset('sub-top-misaligned');
    await wsm.waitForFrames(12);
    await wsm.applyAutoDelay();
    await wsm.waitForFrames(14);
    await snap('cuj03-sub-top-crossover-notch');
    await wsm.setOctaveSmoothing('1/12');

    // 4. Noisy crowd coherence panel before & after Hard Cutoff (γ² >= 50%)
    await wsm.selectLiveSlotPreset('noisy-crowd');
    await wsm.waitForFrames(12);
    await wsm.applyAutoDelay();
    await wsm.setChartPlotType(2, 'coherence');
    await wsm.setChartCoherence(1, 'off');
    await wsm.waitForFrames(14);
    await snap('cuj03-noisy-coherence-panel');

    await wsm.setChartCoherence(1, 'cutoff', 0.5);
    await expect(wsm.chartPanel(1).getByTestId('select-coherence-mode')).toHaveValue('cutoff');
    await expect(wsm.chartPanel(1).getByTestId('select-coherence-threshold')).toHaveValue('0.5');
    await wsm.waitForFrames(14);
    await snap('cuj03-coherence-hard-cutoff');

    // 5. tf-dual Impulse Linear + Impulse ETC dB on comb-filtering
    await wsm.selectLayout('tf-dual');
    await wsm.selectLiveSlotPreset('comb-filtering');
    await wsm.waitForFrames(12);
    await wsm.applyAutoDelay();
    await wsm.setChartPlotType(0, 'impulse');
    await wsm.setChartPlotType(1, 'etc');
    await wsm.waitForFrames(12);
    await snap('cuj03-impulse-linear-and-etc-db');
  });

  // CUJ-4: Multi-Mic Simultaneous Live Slots & N-Input Spatial Power Average (Math Union)
  await ctx.runIsolated(async (session) => {
    const { page, baseUrl, snap } = session;
    const wsm = new WsmPageDriver(page);
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    await wsm.selectLayout('tf-dual');
    await wsm.selectLiveSlotPreset('pa-room-modes');
    await wsm.waitForFrames(10);
    await wsm.applyAutoDelay();

    // Add 2nd & 3rd simultaneous live measurement slots
    await wsm.addLiveMeasurement('House Left Mid');
    await wsm.selectLiveSlotPreset('comb-filtering');
    await wsm.waitForFrames(10);
    await wsm.applyAutoDelay();

    await wsm.addLiveMeasurement('Balcony Lip');
    await wsm.selectLiveSlotPreset('flat-delayed');
    await wsm.waitForFrames(10);
    await wsm.applyAutoDelay();

    await expect(wsm.app.locator('[data-testid^="source-item-live-"]')).toHaveCount(3);
    await wsm.setSourceVisibilityByName('Balcony Lip', false);
    await wsm.waitForFrames(6);
    await snap('cuj04-three-live-mics-sidebar');

    // Re-show Balcony Lip & create 3-mic Power Average (RMS) Math Union
    await wsm.setSourceVisibilityByName('Balcony Lip', true);
    await wsm.addMathUnion({
      operation: 'power-avg',
      sourcePatterns: [/Live Measurement/i, /House Left Mid/i, /Balcony Lip/i],
    });
    await expect(wsm.app.locator('[data-testid^="source-item-union-"]')).toHaveCount(1);
    await wsm.waitForFrames(8);
    await snap('cuj04-math-union-power-avg');

    // Exercise Undo / Redo on authored Math Union
    await wsm.byTestId('btn-undo').click();
    await wsm.byTestId('btn-redo').click();
    await expect(wsm.app.locator('[data-testid^="source-item-union-"]')).toHaveCount(1);

    // Reload and verify URL (?layout=tf-dual) + IndexedDB persistence
    expect(page.url()).toContain('layout=tf-dual');
    await page.reload();
    await wsm.waitForLiveSignal();
    await expect(wsm.app.locator('wsm-chart-panel')).toHaveCount(2);
    await expect(wsm.app.locator('[data-testid^="source-item-live-"]')).toHaveCount(3);
    await expect(wsm.app.locator('[data-testid^="source-item-union-"]')).toHaveCount(1);
    await wsm.waitForFrames(8);
    await snap('cuj04-reloaded-persisted-state');
  });
}
