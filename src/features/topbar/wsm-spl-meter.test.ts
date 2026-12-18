// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { evaluateMonitoredMetricDb } from '../../domain/spl/spl-compliance.js';
import type { SourceData } from '../../domain/sources/source-data.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type { BroadbandLevelsSnapshot } from '../../dsp/weighting-meters.js';
import { WsmSplMeter } from './wsm-spl-meter.js';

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

describe('WsmSplMeter alert evaluation & recovery', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function mountMeter(props: Partial<WsmSplMeter>): Promise<WsmSplMeter> {
    const el = new WsmSplMeter();
    Object.assign(el, props);
    document.body.appendChild(el);
    await el.updateComplete;
    return el;
  }

  it('clears alert outline in Tuning mode immediately when live SPL drops below warning threshold, even if 15m Leq was elevated', async () => {
    const loudSnap = makeSnapshot({
      fastA: 103.5,
      leq15mA: 103.5,
      allTimePeakZ: 109.0,
      recentPeakZ: 108.0,
    });
    expect(
      evaluateMonitoredMetricDb(loudSnap, DEFAULT_SPL_ALERT_THRESHOLDS, 'tuning', 'A', 'Fast'),
    ).toBe(103.5);

    const el = await mountMeter({
      workspaceMode: 'tuning',
      splWeighting: 'A',
      splTime: 'Fast',
      levels: loudSnap,
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    });
    const bar = el.shadowRoot!.querySelector('[data-testid="spl-meter-bar"]')!;
    expect(bar.classList.contains('alert-limit')).toBe(true);

    // Signal returns to 74.5 dBA while historical 15-minute LAeq remains 101.2 dBA
    const recoveredSnap = makeSnapshot({
      fastA: 74.5,
      leq15mA: 101.2,
      allTimePeakZ: 109.0,
      recentPeakZ: 82.0,
    });
    expect(
      evaluateMonitoredMetricDb(recoveredSnap, DEFAULT_SPL_ALERT_THRESHOLDS, 'tuning', 'A', 'Fast'),
    ).toBe(74.5);

    el.levels = recoveredSnap;
    await el.updateComplete;
    expect(bar.classList.contains('alert-limit')).toBe(false);
    expect(bar.classList.contains('alert-warn')).toBe(false);
  });

  it('uses short-term recentPeakDbZ for Show mode LZpeak alerts so transients recover instead of latching all-time peak', async () => {
    const snapAfterTransient = makeSnapshot({
      fastA: 78.0,
      leq15mA: 82.0,
      allTimePeakZ: 112.0,
      recentPeakZ: 88.0,
    });
    const peakThresholds = {
      ...DEFAULT_SPL_ALERT_THRESHOLDS,
      metric: 'LZpeak' as const,
      warningDb: 98,
      limitDb: 102,
    };
    expect(evaluateMonitoredMetricDb(snapAfterTransient, peakThresholds, 'show')).toBe(88.0);
  });

  it('never mounts or unmounts status badge in Tuning mode on peaks while keeping a fixed badge slot in Show mode', async () => {
    const quietSnap = makeSnapshot({
      fastA: 72.0,
      leq15mA: 72.0,
      allTimePeakZ: 80.0,
      recentPeakZ: 76.0,
    });
    const loudSnap = makeSnapshot({
      fastA: 103.5,
      leq15mA: 103.5,
      allTimePeakZ: 109.0,
      recentPeakZ: 108.0,
    });

    const tuningEl = await mountMeter({
      workspaceMode: 'tuning',
      splWeighting: 'A',
      splTime: 'Fast',
      levels: loudSnap,
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    });
    const tuningBar = tuningEl.shadowRoot!.querySelector('[data-testid="spl-meter-bar"]')!;
    const loudCount = tuningBar.childElementCount;
    tuningEl.levels = quietSnap;
    await tuningEl.updateComplete;
    expect(loudCount).toBe(tuningBar.childElementCount);

    const showEl = await mountMeter({
      workspaceMode: 'show',
      splWeighting: 'A',
      splTime: 'Fast',
      levels: quietSnap,
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    });
    const showBar = showEl.shadowRoot!.querySelector('[data-testid="spl-meter-bar"]')!;
    const showQuietCount = showBar.childElementCount;
    showEl.levels = loudSnap;
    await showEl.updateComplete;
    expect(showQuietCount).toBe(showBar.childElementCount);
  });

  it('derives LC-LA from worstLevels and shows em-dash for silence-floor selected mic in Show mode (WSM-1)', async () => {
    const silentSnap = makeSnapshot({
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

    const el = await mountMeter({
      workspaceMode: 'show',
      splWeighting: 'A',
      splTime: 'Fast',
      levels: silentSnap,
      allLiveSources: [
        {
          id: 'live-1',
          name: 'FOH Mic 1',
          kind: 'measurement',
          color: '#38bdf8',
          visible: true,
          active: true,
          gainOffsetDb: 0,
          delayOffsetMs: 0,
          invertPolarity: false,
          notes: '',
          createdAt: '2026-01-01T00:00:00Z',
          sampleRate: 48000,
          freqData: {} as SourceData['freqData'],
          timeData: {} as SourceData['timeData'],
          levels: loudSnap,
        },
      ],
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    });

    const bar = el.shadowRoot!.querySelector('[data-testid="spl-meter-bar"]')!;
    const badge = el.shadowRoot!.querySelector('[data-testid="spl-status-badge"]')!;
    expect(bar.classList.contains('alert-limit')).toBe(true);
    expect(bar.textContent).toContain('+8.4dB');
    expect(badge.getAttribute('title')).toContain('FOH Mic 1');
    expect(bar.textContent).toContain('—');
  });

  it('dims LCD and renders em-dash readouts while hardware is disconnected (WSM-4)', async () => {
    const loudSnap = makeSnapshot({
      fastA: 103.5,
      leq15mA: 103.5,
      allTimePeakZ: 109.0,
      recentPeakZ: 108.0,
    });
    const el = await mountMeter({
      workspaceMode: 'tuning',
      splWeighting: 'A',
      splTime: 'Fast',
      levels: loudSnap,
      isHardwareDisconnected: true,
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
    });
    const bar = el.shadowRoot!.querySelector('[data-testid="spl-meter-bar"]')!;
    expect(bar.classList.contains('disconnected')).toBe(true);
    expect(bar.classList.contains('alert-limit')).toBe(false);
    expect(bar.textContent).toContain('—');
  });
});
