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
        applyFeedbackNotchToEq: () => 'eq-1',
        getEqSources: () => [eq],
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

  it('clears pending reset timer on hostDisconnected', () => {
    vi.useFakeTimers();
    const host = makeHost();
    const ctrl = new ShowNotchController(host);
    ctrl.armOrConfirmResetLog(() => {});
    expect(ctrl.resetLogArmed).toBe(true);
    ctrl.hostDisconnected();
    vi.advanceTimersByTime(4000);
    expect(ctrl.resetLogArmed).toBe(true);
  });
});
