// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Virtual Parametric EQ, Crossovers, Auto-Match Room & Predict-to-Measure `.FRD`
 * Critical User Journeys (CUJ-5 – CUJ-6).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc } from 'stagebus/doc-tools';
import { WsmPageDriver } from '../../tests/e2e/wsm-page-driver.ts';
import { writeSyntheticPredictedFrd, type WsmCujRunContext } from './cuj-helpers.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'eq-and-frd',
  title: 'Virtual Parametric EQ & Predict-to-Measure `.FRD`',
  summary:
    'Verifies Virtual Parametric EQ crossovers (`LR24`), `Auto-Match Room`, manual peaking bands with Gain/Delay/Polarity DSP controls, Bypass toggle with Undo/Redo, synthetic `.FRD` import with passband auto-normalization, `.FRD` export, and binary Measured-minus-Predicted `dB Difference`.',
  scriptPath: 'docs/scripts/cuj-eq-and-frd.ts',
  journeys: [
    {
      id: 'CUJ-5',
      title: 'Virtual Parametric EQ, Crossovers, `Auto-Match Room`, On-Chart Handles & Bypass',
      routes: '`/?layout=tf-dual` (Tuning Mode · Virtual EQ Inspector)',
      steps: [
        'Target `"FOH Room Avg"`, configure `LR24` HPF (`80 Hz`), and run `Auto-Match Room`.',
        'Add a manual peaking band and adjust Output Gain, Electronic Delay, and Polarity (`Ø`), verifying on-chart numbered EQ handles.',
        'Toggle `Mute/Bypass` comparing processed vs. bypassed curve and verify Undo/Redo.',
      ],
      shots: [
        {
          shot: 'cuj05-virtual-eq-auto-match',
          caption:
            'Virtual Parametric EQ with LR24 HPF, Auto-Match Room cuts, and numbered on-chart handles',
        },
        {
          shot: 'cuj05-virtual-eq-manual-band-dsp',
          caption: 'Manual peaking band plus Output Gain, Electronic Delay, and Polarity (`Ø`)',
        },
        {
          shot: 'cuj05-virtual-eq-bypassed',
          caption: 'Bypassed Virtual EQ state comparing raw room curve',
        },
      ],
    },
    {
      id: 'CUJ-6',
      title:
        'Predict-to-Measure `.FRD` Import, Passband Auto-Normalization, `dB Difference` & `.FRD` Export',
      routes: '`/?layout=tf-dual` (Tuning Mode · Stored Trace & Math Union)',
      steps: [
        'Import a synthetic absolute-SPL `.FRD` verifying automatic `200 Hz–2 kHz` passband normalization onto the `0 dB` transfer-function axis.',
        'Nudge Gain/Delay offsets in `Stored Trace Inspector` and trigger `Export .FRD`.',
        'Build a binary `Math Union` (`dB Difference A / B`) isolating room/rigging error.',
      ],
      shots: [
        {
          shot: 'cuj06-frd-imported-normalized',
          caption:
            'Imported absolute-SPL `.FRD` auto-normalized onto `0 dB` transfer-function axis',
        },
        {
          shot: 'cuj06-stored-trace-offsets-export',
          caption: 'Stored Trace Inspector with Gain/Delay offset nudges and Export `.FRD`',
        },
        {
          shot: 'cuj06-measured-minus-predicted-diff',
          caption: 'Binary Math Union computing Measured-minus-Predicted `dB Difference (A / B)`',
        },
      ],
    },
  ],
};

export async function runEqAndFrdJourneys(ctx: WsmCujRunContext): Promise<void> {
  console.log('Running CUJ suite: eq-and-frd (CUJ-5 – CUJ-6)...');

  // CUJ-5: Virtual Parametric EQ, Crossovers, Auto-Match Room, On-Chart Handles & Bypass
  await ctx.runIsolated(async (session) => {
    const { baseUrl, snap } = session;
    const wsm = new WsmPageDriver(session.page);
    await wsm.goto(baseUrl);
    await wsm.waitForLiveSignal();

    await wsm.selectLayout('tf-dual');
    await wsm.selectLiveSlotPreset('pa-room-modes');
    await wsm.waitForFrames(12);
    await wsm.applyAutoDelay();
    await wsm.waitForFrames(12);
    await wsm.captureStoredTrace('FOH Room Avg');
    await wsm.setSourceVisibilityByName('Live Measurement', false);

    // 1. Add Virtual EQ targeting FOH Room Avg with LR24 80 Hz HPF + Auto-Match Room
    await wsm.addVirtualEq({ hpfTopology: 'linkwitz-riley-24' });
    const eqInspector = wsm.byTestId('inspector-eq-source');
    const hpfFreq = eqInspector.getByTestId('eq-hpf-freq');
    await hpfFreq.fill('80');
    await hpfFreq.dispatchEvent('change');
    await wsm.app.locator('#wsm-eq-target-source').selectOption({ label: 'FOH Room Avg' });
    await wsm.byTestId('btn-auto-flatten-eq').click();
    await wsm.waitForFrames(8);
    await snap('cuj05-virtual-eq-auto-match');

    // 2. Add manual peaking band + adjust Output Gain, Electronic Delay, and Polarity
    const beforeBands = await eqInspector.locator('[data-testid^="eq-band-"]').count();
    await eqInspector.getByTestId('btn-add-eq-band').click();
    await expect(eqInspector.locator('[data-testid^="eq-band-"]')).toHaveCount(beforeBands + 1);

    const gainInput = eqInspector.getByTestId('eq-dsp-gain');
    await gainInput.fill('-2');
    await gainInput.dispatchEvent('change');

    const delayInput = eqInspector.getByTestId('eq-dsp-delay');
    await delayInput.fill('1.5');
    await delayInput.dispatchEvent('change');

    const polarityCheckbox = eqInspector.getByTestId('eq-dsp-polarity');
    await polarityCheckbox.check();
    await expect(polarityCheckbox).toBeChecked();
    await wsm.waitForFrames(8);
    await snap('cuj05-virtual-eq-manual-band-dsp');

    // 3. Toggle Bypass/Mute and verify Undo/Redo
    const mutedCheckbox = eqInspector.getByTestId('eq-dsp-muted');
    await mutedCheckbox.check();
    await expect(mutedCheckbox).toBeChecked();
    await wsm.waitForFrames(8);
    await snap('cuj05-virtual-eq-bypassed');

    await wsm.byTestId('btn-undo').click();
    await expect(mutedCheckbox).not.toBeChecked();
    await wsm.byTestId('btn-redo').click();
    await expect(mutedCheckbox).toBeChecked();
  });

  // CUJ-6: Predict-to-Measure .FRD Import, Passband Auto-Normalization, dB Difference & .FRD Export
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wsm-cuj-frd-'));
  try {
    const frdPath = writeSyntheticPredictedFrd(tmpDir);
    await ctx.runIsolated(async (session) => {
      const { page, baseUrl, snap } = session;
      const wsm = new WsmPageDriver(page);
      await wsm.goto(baseUrl);
      await wsm.waitForLiveSignal();

      await wsm.selectLayout('tf-dual');
      await wsm.setOctaveSmoothing('1/3');
      await wsm.selectLiveSlotPreset('pa-room-modes');
      await wsm.waitForFrames(12);
      await wsm.applyAutoDelay();
      await wsm.waitForFrames(12);
      await wsm.captureStoredTrace('FOH Measured');
      await wsm.setSourceVisibilityByName('Live Measurement', false);

      // 1. Import synthetic absolute-SPL .FRD (passband auto-normalized onto 0 dB TF axis)
      await wsm.importFrdFile(frdPath);
      await expect(wsm.app.locator('[data-testid^="source-item-stored-"]')).toHaveCount(2);
      await expect(wsm.byTestId('inspector-stored-source')).toBeVisible();
      await wsm.waitForFrames(6);
      await snap('cuj06-frd-imported-normalized');

      // 2. Nudge Gain/Delay offsets and verify Export .FRD download
      const gainOffsetInput = wsm.app.getByLabel('Stored Gain Offset (dB)');
      await gainOffsetInput.fill('1.5');
      await gainOffsetInput.dispatchEvent('input');
      const delayOffsetInput = wsm.app.getByLabel('Stored Delay Offset (ms)');
      await delayOffsetInput.fill('0.4');
      await delayOffsetInput.dispatchEvent('input');
      await wsm.waitForFrames(6);

      const downloadPromise = page.waitForEvent('download');
      await wsm.byTestId('btn-export-stored-frd').click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.frd$/i);
      await snap('cuj06-stored-trace-offsets-export');

      // 3. Build binary Math Union (dB Difference A / B)
      await wsm.addMathUnion({
        operation: 'diff-db',
        sourceAPattern: /FOH Measured/i,
        sourceBPattern: /foh-mix-position-predicted/i,
      });
      await expect(wsm.app.locator('[data-testid^="source-item-union-"]')).toHaveCount(1);
      await wsm.waitForFrames(8);
      await snap('cuj06-measured-minus-predicted-diff');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
