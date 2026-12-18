// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type { BroadbandLevelsSnapshot } from '../../dsp/weighting-meters.js';
import {
  evaluateMonitoredMetricDb,
  evaluateShowComplianceSummary,
  isSilenceFloorDb,
} from './spl-compliance.js';

function makeSnapshot(params: {
  fastA: number;
  leq15mA: number;
  allTimePeakZ: number;
  recentPeakZ: number;
  cMinusALeq1mDb?: number;
}): BroadbandLevelsSnapshot {
  const curveLevels = {
    Fast: params.fastA,
    Slow: params.fastA,
    Impulse: params.fastA,
    Leq: params.leq15mA,
  };
  return {
    levelsDb: { A: curveLevels, C: curveLevels, Z: curveLevels },
    peaksDb: { A: params.allTimePeakZ, C: params.allTimePeakZ, Z: params.allTimePeakZ },
    referenceRmsDb: -12,
    referencePeakDb: -3,
    splOffsetDb: 100,
    rollingLeq: {
      leq1m: { A: params.fastA, C: params.fastA, Z: params.fastA },
      leq5m: { A: params.leq15mA, C: params.leq15mA, Z: params.leq15mA },
      leq15m: { A: params.leq15mA, C: params.leq15mA, Z: params.leq15mA },
      leq60m: { A: params.leq15mA, C: params.leq15mA, Z: params.leq15mA },
      cMinusALeq1mDb: params.cMinusALeq1mDb ?? 0,
      recentPeakDbZ: params.recentPeakZ,
    },
  };
}

describe('spl-compliance', () => {
  it('detects silence-floor readings accurately', () => {
    expect(isSilenceFloorDb(-40)).toBe(true);
    expect(isSilenceFloorDb(-39.9)).toBe(true);
    expect(isSilenceFloorDb(Number.NaN)).toBe(true);
    expect(isSilenceFloorDb(-39.8)).toBe(false);
    expect(isSilenceFloorDb(94.0)).toBe(false);
  });

  it('evaluates worst-case compliance across visible live sources in Show mode', () => {
    const quietSnap = makeSnapshot({
      fastA: -40.0,
      leq15mA: -40.0,
      allTimePeakZ: -40.0,
      recentPeakZ: -40.0,
    });
    const loudSnap = makeSnapshot({
      fastA: 104.0,
      leq15mA: 103.5,
      allTimePeakZ: 108.0,
      recentPeakZ: 106.0,
      cMinusALeq1mDb: 8.4,
    });

    const summary = evaluateShowComplianceSummary({
      levels: quietSnap,
      allLiveSources: [
        {
          name: 'Hidden Loud',
          visible: false,
          levels: makeSnapshot({ fastA: 115, leq15mA: 115, allTimePeakZ: 115, recentPeakZ: 115 }),
        },
        { name: 'FOH Mic 1', visible: true, levels: loudSnap },
      ],
      thresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      workspaceMode: 'show',
      splWeighting: 'A',
      splTime: 'Fast',
    });

    expect(summary.status).toBe('limit');
    expect(summary.isLimit).toBe(true);
    expect(summary.isWarn).toBe(false);
    expect(summary.worstSourceName).toBe('FOH Mic 1');
    expect(summary.cMinusADb).toBe(8.4);
    expect(summary.currentSpl).toBe(-40.0);
  });

  it('returns status off and suppresses warn/limit when hardware is disconnected', () => {
    const loudSnap = makeSnapshot({
      fastA: 104.0,
      leq15mA: 103.5,
      allTimePeakZ: 108.0,
      recentPeakZ: 106.0,
    });
    const summary = evaluateShowComplianceSummary({
      levels: loudSnap,
      thresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      workspaceMode: 'show',
      splWeighting: 'A',
      splTime: 'Fast',
      isHardwareDisconnected: true,
    });
    expect(summary.status).toBe('off');
    expect(summary.isLimit).toBe(false);
    expect(summary.isWarn).toBe(false);
    expect(evaluateMonitoredMetricDb(loudSnap, DEFAULT_SPL_ALERT_THRESHOLDS, 'show')).toBe(103.5);
  });
});
