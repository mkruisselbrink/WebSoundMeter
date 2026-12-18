// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_PROFILES,
  computeTrackMatchToleranceHz,
  computeWindowAwareMinQ,
  scanSpectrumForCandidates,
  type FeedbackScratchBuffers,
} from './feedback-discriminators.js';

function createScratch(binCount: number): FeedbackScratchBuffers {
  return {
    instModule: new Float32Array(binCount),
    instRefModule: new Float32Array(binCount),
    bgModule: new Float32Array(binCount),
    bgRef: new Float32Array(binCount),
    prefixPowerM: new Float64Array(binCount + 1),
    prefixPowerR: new Float64Array(binCount + 1),
    promDbScratch: new Float32Array(binCount),
  };
}

function createNoiseSpectrum(binCount: number, floorAmp = 0.004): Float32Array {
  const spec = new Float32Array(binCount);
  spec.fill(floorAmp);
  return spec;
}

describe('feedback-discriminators', () => {
  const sampleRate = 48000;
  const fftSize = 4096;
  const binCount = fftSize / 2 + 1;
  const df = sampleRate / fftSize; // ~11.71875 Hz

  it('computes track-matching tolerances and window-aware minimum Q bounds', () => {
    expect(computeTrackMatchToleranceHz(100, df)).toBeCloseTo(1.35 * df, 4);
    expect(computeTrackMatchToleranceHz(2000, df)).toBeGreaterThan(35);
    expect(computeTrackMatchToleranceHz(20000, df)).toBe(90);

    expect(computeWindowAwareMinQ(12, 1000, 0)).toBe(12);
    expect(computeWindowAwareMinQ(12, 200, df)).toBeLessThan(12);
    expect(computeWindowAwareMinQ(12, 8000, df)).toBe(12);
  });

  it('detects isolated high-Q feedback peaks with parabolic interpolation while rejecting broad bumps', () => {
    const module = createNoiseSpectrum(binCount, 0.005);
    // Sharp narrowband howl around 2500 Hz
    const kPeak = Math.round(2500 / df);
    module[kPeak - 1] = 0.04;
    module[kPeak] = 0.25;
    module[kPeak + 1] = 0.06;

    // Broad wide Q peak around 800 Hz (many adjacent bins raised)
    const kWide = Math.round(800 / df);
    for (let offset = -12; offset <= 12; offset++) {
      module[kWide + offset] = 0.09 * Math.exp(-(offset * offset) / 48);
    }

    const { candidates, refEnergyActive } = scanSpectrumForCandidates({
      module,
      refModule: undefined,
      referenceRmsDb: undefined,
      df,
      profile: FEEDBACK_PROFILES['foh-normal'],
      scratch: createScratch(binCount),
    });

    expect(refEnergyActive).toBe(false);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].frequencyHz).toBeGreaterThan(kPeak * df);
    expect(candidates[0].frequencyHz).toBeLessThan((kPeak + 0.5) * df);
    expect(candidates[0].prominenceDb).toBeGreaterThan(15);
    expect(candidates[0].estimatedQ).toBeGreaterThan(12);
    expect(candidates[0].hasHarmonicStructure).toBe(false);
  });

  it('vetoes musical harmonic series via the Harmonic Comb Sieve unless prominence is extreme (>=28 dB)', () => {
    const module = createNoiseSpectrum(binCount, 0.004);
    const f0 = 330;
    // Fundamental + 2nd + 3rd harmonics with ~20 dB prominence
    for (const mult of [1, 2, 3]) {
      const k = Math.round((f0 * mult) / df);
      module[k - 1] = 0.01;
      module[k] = mult === 1 ? 0.05 : 0.032;
      module[k + 1] = 0.01;
    }

    const scratch = createScratch(binCount);
    const vetoed = scanSpectrumForCandidates({
      module,
      refModule: undefined,
      referenceRmsDb: undefined,
      df,
      profile: FEEDBACK_PROFILES['foh-normal'],
      scratch,
    });
    expect(vetoed.candidates).toHaveLength(0);

    // Disabling harmonicVetoEnabled still flags hasHarmonicStructure: true on detected partials
    const unvetoed = scanSpectrumForCandidates({
      module,
      refModule: undefined,
      referenceRmsDb: undefined,
      df,
      profile: {
        ...FEEDBACK_PROFILES['foh-normal'],
        harmonicVetoEnabled: false,
      },
      scratch,
    });
    expect(unvetoed.candidates.length).toBeGreaterThan(0);
    expect(unvetoed.candidates.some((c) => c.hasHarmonicStructure)).toBe(true);
  });

  it('applies playback-veto vs closed-loop-mix reference discrimination accurately', () => {
    const module = createNoiseSpectrum(binCount, 0.004);
    const refModule = createNoiseSpectrum(binCount, 0.004);
    const kMixTone = Math.round(1500 / df);
    const kStageHowl = Math.round(3200 / df);

    // 1500 Hz exists prominently in BOTH measurement and reference mix
    module[kMixTone] = 0.16;
    refModule[kMixTone] = 0.15;

    // 3200 Hz exists ONLY in measurement mic (stage wedge loop)
    module[kStageHowl] = 0.22;

    const scratch = createScratch(binCount);

    const closedLoop = scanSpectrumForCandidates({
      module,
      refModule,
      referenceRmsDb: -18,
      df,
      profile: FEEDBACK_PROFILES['foh-normal'],
      refMode: 'closed-loop-mix',
      scratch,
    });
    expect(closedLoop.refEnergyActive).toBe(true);
    const mixCand = closedLoop.candidates.find((c) => Math.abs(c.frequencyHz - 1500) < 30);
    const stageCand = closedLoop.candidates.find((c) => Math.abs(c.frequencyHz - 3200) < 30);
    expect(mixCand?.loopLocation).toBe('in-mix');
    expect(stageCand?.loopLocation).toBe('stage-only');

    const playbackVeto = scanSpectrumForCandidates({
      module,
      refModule,
      referenceRmsDb: -18,
      df,
      profile: FEEDBACK_PROFILES['foh-normal'],
      refMode: 'playback-veto',
      scratch,
    });
    expect(playbackVeto.candidates).toHaveLength(1);
    expect(Math.abs(playbackVeto.candidates[0].frequencyHz - 3200)).toBeLessThan(30);
    expect(playbackVeto.candidates[0].loopLocation).toBe('stage-only');
  });
});
