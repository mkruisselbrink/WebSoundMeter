// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types and constants for SPL & Leq history data contracts,
 * compliance alert thresholds, and energy-to-dB conversion.
 */

/** Capacity of the 4 Hz Tier A SPL history ring buffer (5 minutes). */
export const SPL_TIER_A_CAPACITY = 1200; // 5 minutes @ 4 Hz (250 ms)
/** Capacity of the 1 Hz Tier B SPL history ring buffer (4 hours). */
export const SPL_TIER_B_CAPACITY = 14400; // 4 hours @ 1 Hz (1000 ms)
/** Maximum age in milliseconds for restoring a persisted SPL history checkpoint. */
export const SPL_CHECKPOINT_MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes

/** Supported time-axis window durations in seconds for the SPL history chart. */
export type SplHistoryWindowSec = 60 | 300 | 900 | 3600 | 14400;

/** Trace selection mode rendered on the SPL history chart. */
export type SplHistoryTraceMode =
  'dba-fast-leq1m' | 'dba-dbc-leq1m' | 'compliance-15m' | 'multi-slot';

/** SPL or Leq metric monitored against compliance warning and limit thresholds. */
export type SplAlertMetric =
  'LAeq15m' | 'LAeq60m' | 'LAeq5m' | 'LAeq1m' | 'LAF' | 'LCeq1m' | 'LZpeak';

/** Configuration for SPL compliance warning and limit alert thresholds. */
export interface SplAlertThresholds {
  readonly enabled: boolean;
  readonly metric: SplAlertMetric;
  readonly warningDb: number;
  readonly limitDb: number;
}

/** Default 15-minute LAeq compliance alert thresholds. */
export const DEFAULT_SPL_ALERT_THRESHOLDS: SplAlertThresholds = {
  enabled: true,
  metric: 'LAeq15m',
  warningDb: 98.0,
  limitDb: 102.0,
};

/** Downsampled SPL and Leq time-series snapshot exported for chart rendering. */
export interface SplHistoryData {
  readonly epochSeq: number;
  readonly length: number;
  readonly stepSec: number;
  readonly timeSec: Float32Array;
  readonly shortTermDbA: Float32Array;
  readonly shortTermDbC: Float32Array;
  readonly leq1mDbA: Float32Array;
  readonly leq1mDbC: Float32Array;
  readonly leq15mDbA: Float32Array;
  readonly leq60mDbA: Float32Array;
  readonly peakDb: Float32Array;
}

/** Serializable 1 Hz Tier B SPL history state persisted across page reloads. */
export interface SplHistoryCheckpoint {
  readonly id: string;
  readonly savedAtMs: number;
  readonly sampleRate: number;
  readonly splOffsetDb: number;
  readonly tierBCount: number;
  readonly tierBHead: number;
  readonly energyA: number[];
  readonly energyC: number[];
  readonly energyZ: number[];
  readonly shortTermDbA: number[];
  readonly shortTermDbC: number[];
  readonly peakDb: number[];
}

/** Converts mean-square signal energy to calibrated dB SPL using `splOffsetDb`. */
export function energyToDb(meanSq: number, splOffsetDb: number): number {
  return meanSq > 1e-20 ? 10.0 * Math.log10(meanSq) + splOffsetDb : -140.0 + splOffsetDb;
}
