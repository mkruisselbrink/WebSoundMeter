// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetectedFeedbackTrack } from '../../dsp/feedback-detector.js';
import type { EqualizerSourceConfig } from '../../domain/sources/eq-source.js';
import { ShowNotchController } from './show-notch-controller.js';

function makeHost(): ReactiveControllerHost & { updateCount: number } {
  const controllers: ReactiveController[] = [];
  return {
    updateCount: 0,
    addController(c: ReactiveController) {
      controllers.push(c);
    },
    removeController() {},
    requestUpdate() {
      this.updateCount += 1;
    },
    updateComplete: Promise.resolve(true),
  };
}

describe('ShowNotchController', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('arms reset log on first click, times out after 4s, and confirms on second click', () => {
    vi.useFakeTimers();
    const host = makeHost();
    const ctrl = new ShowNotchController(host);
    const onConfirm = vi.fn();

    ctrl.armOrConfirmResetLog(onConfirm);
    expect(ctrl.resetLogArmed).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();

    vi.advanceTimersByTime(4000);
    expect(ctrl.resetLogArmed).toBe(false);

    ctrl.armOrConfirmResetLog(onConfirm);
    ctrl.armOrConfirmResetLog(onConfirm);
    expect(ctrl.resetLogArmed).toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('applies feedback notch, formats summary, and dismisses cleanly', () => {
    const host = makeHost();
    const ctrl = new ShowNotchController(host);
    const track: DetectedFeedbackTrack = {
      id: 'ring-1',
      slotId: 'live-1',
      slotName: 'Lead Vox',
      slotColor: '#38bdf8',
      frequencyHz: 2480,
      isoBandHz: 2500,
      isoBandLabel: '2.5 kHz',
      musicalNote: 'Eb7',
      peakLevelDb: -12,
      prominenceDb: 14,
      estimatedQ: 24,
      durationMs: 600,
      firstDetectedAt: '12:00:00',
      latchRemainingRatio: 1,
      state: 'feedback',
    };
    const eq: EqualizerSourceConfig = {
      id: 'eq-1',
      name: 'Show EQ',
      color: '#10b981',
      visible: true,
      targetSourceId: 'live-1',
      bands: [{ enabled: true, type: 'peaking', frequency: 2480, gainDb: -6, q: 24 }],
      createdAt: '2026-01-01T00:00:00Z',
    };
    const persistState = vi.fn();
    ctrl.applyFeedbackNotch(
      {
        authored: {
          applyFeedbackNotch: () => 'eq-1',
          eq: [eq],
        },
      },
      { persistState },
      track,
    );

    expect(persistState).toHaveBeenCalledWith('none');
    expect(ctrl.lastNotchConfirmation).toEqual({
      eqId: 'eq-1',
      summary: 'Notch EQ: 2.48 kHz · -6 dB · Q 24',
    });

    ctrl.dismissNotchConfirmation();
    expect(ctrl.lastNotchConfirmation).toBeNull();
  });

  it('clears pending reset timer and disarms resetLogArmed on hostDisconnected', () => {
    vi.useFakeTimers();
    const host = makeHost();
    const ctrl = new ShowNotchController(host);
    ctrl.armOrConfirmResetLog(() => {});
    expect(ctrl.resetLogArmed).toBe(true);
    ctrl.hostDisconnected();
    expect(ctrl.resetLogArmed).toBe(false);
    vi.advanceTimersByTime(4000);
    expect(ctrl.resetLogArmed).toBe(false);
  });

  it('resolves clamped <20 Hz and >20 kHz notch bands to their actual gain and Q instead of fallback defaults', () => {
    const host = makeHost();
    const ctrl = new ShowNotchController(host);
    const subTrack: DetectedFeedbackTrack = {
      id: 'ring-sub',
      slotId: 'live-1',
      slotName: 'Sub',
      slotColor: '#38bdf8',
      frequencyHz: 12,
      isoBandHz: 20,
      isoBandLabel: '20 Hz',
      musicalNote: 'G-1',
      peakLevelDb: -8,
      prominenceDb: 16,
      estimatedQ: 16,
      durationMs: 600,
      firstDetectedAt: '12:00:00',
      latchRemainingRatio: 1,
      state: 'feedback',
    };
    const subEq: EqualizerSourceConfig = {
      id: 'eq-sub',
      name: 'Show EQ Sub',
      color: '#10b981',
      visible: true,
      targetSourceId: 'live-1',
      bands: [{ enabled: true, type: 'peaking', frequency: 20, gainDb: -12, q: 16 }],
      createdAt: '2026-01-01T00:00:00Z',
    };

    ctrl.applyFeedbackNotch(
      {
        authored: {
          applyFeedbackNotch: () => 'eq-sub',
          eq: [subEq],
        },
      },
      null,
      subTrack,
    );
    expect(ctrl.lastNotchConfirmation).toEqual({
      eqId: 'eq-sub',
      summary: 'Notch EQ: 20 Hz · -12 dB · Q 16',
    });

    const ultrasonicTrack: DetectedFeedbackTrack = {
      ...subTrack,
      id: 'ring-hf',
      frequencyHz: 22000,
      isoBandHz: 20000,
      isoBandLabel: '20 kHz',
    };
    const hfEq: EqualizerSourceConfig = {
      ...subEq,
      id: 'eq-hf',
      bands: [{ enabled: true, type: 'peaking', frequency: 20000, gainDb: -9, q: 14 }],
    };

    ctrl.applyFeedbackNotch(
      {
        authored: {
          applyFeedbackNotch: () => 'eq-hf',
          eq: [hfEq],
        },
      },
      null,
      ultrasonicTrack,
    );
    expect(ctrl.lastNotchConfirmation).toEqual({
      eqId: 'eq-hf',
      summary: 'Notch EQ: 20.00 kHz · -9 dB · Q 14',
    });
  });
});
