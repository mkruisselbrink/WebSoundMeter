// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure SPL / Leq compliance threshold evaluation and multi-slot worst-case summary helpers.
 */

import type { WorkspaceMode } from '../workspace/types.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../../dsp/spl-history.js';
import type {
  BroadbandLevelsSnapshot,
  MeterIntegrationTime,
  WeightingCurve,
} from '../../dsp/weighting-meters.js';

/** Minimal live source shape needed for Show Mode worst-case SPL compliance evaluation. */
export interface LiveSplCandidate {
  readonly name: string;
  readonly visible: boolean;
  readonly levels?: BroadbandLevelsSnapshot;
}

/** Evaluated compliance status and rolled-up SPL/Leq metrics across active live microphones. */
export interface ShowComplianceSummary {
  readonly monitoredDb: number;
  readonly worstLevels: BroadbandLevelsSnapshot | undefined;
  readonly worstSourceName: string | null;
  readonly isLimit: boolean;
  readonly isWarn: boolean;
  readonly status: 'off' | 'ok' | 'warn' | 'limit';
  readonly currentSpl: number;
  readonly currentLeq: number;
  readonly currentPeak: number;
  readonly laeq1m: number;
  readonly laeq15m: number;
  readonly cMinusADb: number;
}

/** Silence-floor cutoff in dB below which SPL/Leq readouts display `—`. */
export const SILENCE_FLOOR_DB = -39.9;

/** Returns true when a dB level is absent or at/below the silence floor. */
export function isSilenceFloorDb(db: number): boolean {
  return !Number.isFinite(db) || db <= SILENCE_FLOOR_DB;
}

/** Evaluates the active SPL or rolling Leq metric in dB for threshold warning and limit checks. */
export function evaluateMonitoredMetricDb(
  levels: BroadbandLevelsSnapshot | undefined,
  thresholds: SplAlertThresholds,
  workspaceMode: WorkspaceMode | undefined = 'tuning',
  splWeighting: WeightingCurve = 'A',
  splTime: MeterIntegrationTime = 'Fast',
): number {
  if (!levels) return -40.0;
  if (workspaceMode !== 'show') {
    return levels.levelsDb[splWeighting][splTime];
  }
  const rolling = levels.rollingLeq;
  switch (thresholds.metric) {
    case 'LAeq15m':
      return rolling ? rolling.leq15m.A : levels.levelsDb.A.Leq;
    case 'LAeq60m':
      return rolling ? rolling.leq60m.A : levels.levelsDb.A.Leq;
    case 'LAeq5m':
      return rolling ? rolling.leq5m.A : levels.levelsDb.A.Leq;
    case 'LAeq1m':
      return rolling ? rolling.leq1m.A : levels.levelsDb.A.Leq;
    case 'LCeq1m':
      return rolling ? rolling.leq1m.C : levels.levelsDb.C.Leq;
    case 'LAF':
      return levels.levelsDb.A.Fast;
    case 'LZpeak':
      return rolling?.recentPeakDbZ ?? levels.peaksDb.Z;
  }
}

/** Evaluates the complete SPL/Leq compliance summary, checking worst-case across visible live mics in Show mode. */
export function evaluateShowComplianceSummary(params: {
  readonly levels?: BroadbandLevelsSnapshot;
  readonly allLiveSources?: readonly LiveSplCandidate[];
  readonly thresholds?: SplAlertThresholds;
  readonly workspaceMode?: WorkspaceMode;
  readonly splWeighting: WeightingCurve;
  readonly splTime: MeterIntegrationTime;
  readonly isHardwareDisconnected?: boolean;
}): ShowComplianceSummary {
  const { levels, splWeighting, splTime } = params;
  const disconnected = Boolean(params.isHardwareDisconnected);
  const thresholds = params.thresholds ?? DEFAULT_SPL_ALERT_THRESHOLDS;
  const currentSpl = levels ? levels.levelsDb[splWeighting][splTime] : -40.0;
  const currentLeq = levels ? levels.levelsDb[splWeighting].Leq : -40.0;
  const currentPeak = levels ? levels.peaksDb[splWeighting] : -40.0;

  let monitoredDb = evaluateMonitoredMetricDb(
    levels,
    thresholds,
    params.workspaceMode,
    splWeighting,
    splTime,
  );

  let worstLevels = levels;
  let worstSourceName: string | null = null;
  if (
    params.workspaceMode === 'show' &&
    params.allLiveSources &&
    params.allLiveSources.length > 0
  ) {
    for (const src of params.allLiveSources) {
      if (!src.visible || !src.levels) continue;
      const candidateDb = evaluateMonitoredMetricDb(
        src.levels,
        thresholds,
        'show',
        splWeighting,
        splTime,
      );
      if (candidateDb > monitoredDb) {
        monitoredDb = candidateDb;
        worstLevels = src.levels;
        worstSourceName = src.name;
      }
    }
  }

  const isLimit = !disconnected && thresholds.enabled && monitoredDb >= thresholds.limitDb;
  const isWarn =
    !disconnected && thresholds.enabled && !isLimit && monitoredDb >= thresholds.warningDb;
  const status: ShowComplianceSummary['status'] = disconnected
    ? 'off'
    : isLimit
      ? 'limit'
      : isWarn
        ? 'warn'
        : 'ok';

  const complianceRolling = worstLevels?.rollingLeq ?? levels?.rollingLeq;
  const laeq1m = complianceRolling
    ? complianceRolling.leq1m.A
    : (worstLevels?.levelsDb.A.Leq ?? currentLeq);
  const laeq15m = complianceRolling
    ? complianceRolling.leq15m.A
    : (worstLevels?.levelsDb.A.Leq ?? currentLeq);
  const cMinusADb = complianceRolling
    ? complianceRolling.cMinusALeq1mDb
    : worstLevels
      ? worstLevels.levelsDb.C.Leq - worstLevels.levelsDb.A.Leq
      : 0;

  return {
    monitoredDb,
    worstLevels,
    worstSourceName,
    isLimit,
    isWarn,
    status,
    currentSpl,
    currentLeq,
    currentPeak,
    laeq1m,
    laeq15m,
    cMinusADb,
  };
}
