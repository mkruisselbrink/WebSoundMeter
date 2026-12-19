// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types for IEC 61672-1 broadband SPL/Leq weighting curves,
 * integration times, and rolling energy snapshots.
 */

import type { WeightingCurve } from 'stagebus/acoustics';

export type { WeightingCurve };

/** IEC 61672-1 meter integration time constant mode. */
export type MeterIntegrationTime = 'Fast' | 'Slow' | 'Impulse' | 'Leq';

/** Rolling multi-window Leq levels, C-minus-A balance, and recent 1 s Z-peak SPL. */
export interface RollingLeqSnapshot {
  readonly leq1m: Record<WeightingCurve, number>;
  readonly leq5m: Record<WeightingCurve, number>;
  readonly leq15m: Record<WeightingCurve, number>;
  readonly leq60m: Record<WeightingCurve, number>;
  readonly cMinusALeq1mDb: number;
  /** Short-term Z-weighted peak (dB SPL) over the active/most-recent 1-second epoch for live LZpeak alerts */
  readonly recentPeakDbZ?: number;
}

/** Accumulated linear energy and peak-squared values for one weighting curve during an epoch. */
export interface EpochCurveEnergy {
  readonly meanSq: number;
  readonly fastSq: number;
  readonly slowSq: number;
  readonly maxPeakSq: number;
  readonly sampleCount: number;
}

/** Per-weighting-curve epoch energy snapshots keyed by `'A' | 'C' | 'Z'`. */
export type EpochEnergySnapshot = Record<WeightingCurve, EpochCurveEnergy>;

/** Snapshot of broadband weighted SPL/Leq levels, peaks, and reference metering state. */
export interface BroadbandLevelsSnapshot {
  readonly levelsDb: Record<WeightingCurve, Record<MeterIntegrationTime, number>>;
  readonly peaksDb: Record<WeightingCurve, number>;
  /** Raw pre-gain ADC input RMS & Peak levels in dBFS for preamp gain-staging */
  readonly inputRmsDbFs?: number;
  readonly inputPeakDbFs?: number;
  readonly referenceRmsDb: number;
  readonly referencePeakDb: number;
  /** Offset added to dBFS to display calibrated dB SPL (default 100 dB or user-calibrated) */
  readonly splOffsetDb: number;
  /** Sliding-window equivalent continuous sound levels (1m, 5m, 15m, 60m) and LCeq-LAeq balance */
  readonly rollingLeq?: RollingLeqSnapshot;
}
