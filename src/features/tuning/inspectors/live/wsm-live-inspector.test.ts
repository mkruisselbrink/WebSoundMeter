// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultLiveSlot } from '../../../../domain/sources/live-slot.js';
import '../calibration/wsm-advanced-settings.js';
import { WsmLiveInspector } from './wsm-live-inspector.js';

describe('WsmLiveInspector', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches simulator vs hardware routing controls and emits all slot/measurement/mixer actions', async () => {
    const slot = createDefaultLiveSlot();
    const el = new WsmLiveInspector();
    el.cfg = slot.config;
    el.liveSlot = slot;
    el.audioInputMode = 'simulator';
    el.availableChannels = 4;
    el.globalReferenceChannel = 1;
    el.canDeleteSlot = true;
    el.delayEstimate = {
      delaySamples: 204,
      subsampleDelaySamples: 204,
      delayMs: 4.25,
      peakAmplitude: 0.92,
      polarity: -1,
    };
    el.mixerWatchEnabled = true;
    el.mixerWatchChannelCount = 6;

    const events: Array<{ type: string; detail: unknown }> = [];
    for (const type of [
      'capture-trace',
      'reset-averaging',
      'delete-live-slot',
      'update-slot-meta',
      'find-and-apply-delay',
      'update-measurement-config',
      'open-mixer-watch',
      'prefetch-mixer-watch',
      'toggle-advanced',
    ]) {
      el.addEventListener(type, (e: Event) => {
        events.push({ type, detail: (e as CustomEvent).detail });
      });
    }

    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.shadowRoot!.querySelector('[data-testid="select-live-slot-preset"]')).not.toBeNull();
    expect(
      el.shadowRoot!.querySelector('[data-testid="select-live-slot-meas-channel"]'),
    ).toBeNull();
    expect(el.shadowRoot!.querySelector('[data-testid="estimated-delay-ms"]')?.textContent).toBe(
      '4.25 ms',
    );
    expect(el.shadowRoot!.textContent).toContain('(−POL)');
    expect(
      el.shadowRoot!.querySelector('[data-testid="btn-tuning-mixer-watch"]')?.textContent,
    ).toContain('ON · 6 ch');

    // Emit actions in simulator mode
    (
      el.shadowRoot!.querySelector('[data-testid="btn-capture-trace"]') as HTMLButtonElement
    ).click();
    (
      el.shadowRoot!.querySelector('[data-testid="btn-delete-live-slot"]') as HTMLButtonElement
    ).click();
    (el.shadowRoot!.querySelector('[data-testid="btn-apply-delay"]') as HTMLButtonElement).click();
    (
      el.shadowRoot!.querySelector('[data-testid="btn-toggle-advanced-meas"]') as HTMLButtonElement
    ).click();

    const mixerBtn = el.shadowRoot!.querySelector(
      '[data-testid="btn-tuning-mixer-watch"]',
    ) as HTMLButtonElement;
    mixerBtn.dispatchEvent(new Event('pointerenter'));
    mixerBtn.click();

    const nameInput = el.shadowRoot!.querySelector(
      '[data-testid="input-live-slot-name"]',
    ) as HTMLInputElement;
    nameInput.value = 'Main Array';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));

    const presetSel = el.shadowRoot!.querySelector(
      '[data-testid="select-live-slot-preset"]',
    ) as HTMLSelectElement;
    presetSel.value = 'pa-room-modes';
    presetSel.dispatchEvent(new Event('change', { bubbles: true }));

    const delayInput = el.shadowRoot!.querySelector(
      '[data-testid="input-ref-delay-ms"]',
    ) as HTMLInputElement;
    delayInput.value = '5.5';
    delayInput.dispatchEvent(new Event('change', { bubbles: true }));

    const fbModeSel = el.shadowRoot!.querySelector(
      '[data-testid="select-feedback-mode"]',
    ) as HTMLSelectElement;
    fbModeSel.value = 'monitor-sensitive';
    fbModeSel.dispatchEvent(new Event('change', { bubbles: true }));

    expect(events.map((e) => e.type)).toEqual([
      'capture-trace',
      'delete-live-slot',
      'find-and-apply-delay',
      'toggle-advanced',
      'prefetch-mixer-watch',
      'open-mixer-watch',
      'update-slot-meta',
      'update-slot-meta',
      'update-measurement-config',
      'update-measurement-config',
    ]);
    expect(events[6].detail).toEqual({ partial: { name: 'Main Array' } });
    expect(events[7].detail).toEqual({ partial: { simulatorPreset: 'pa-room-modes' } });
    expect(events[8].detail).toEqual({ partial: { delayMs: 5.5 } });
    expect(events[9].detail).toEqual({ partial: { feedbackMode: 'monitor-sensitive' } });

    // Switch to hardware mode & mount wsm-advanced-settings
    el.audioInputMode = 'hardware';
    el.showAdvanced = true;
    await el.updateComplete;

    expect(el.shadowRoot!.querySelector('[data-testid="select-live-slot-preset"]')).toBeNull();
    const measChSel = el.shadowRoot!.querySelector(
      '[data-testid="select-live-slot-meas-channel"]',
    ) as HTMLSelectElement;
    expect(measChSel).not.toBeNull();
    measChSel.value = '2';
    measChSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(events.at(-1)).toEqual({
      type: 'update-slot-meta',
      detail: { partial: { measurementChannel: 2 } },
    });

    const adv = el.shadowRoot!.querySelector('wsm-advanced-settings');
    expect(adv).not.toBeNull();
  });

  it('handles omitted liveSlot, gain/polarity/SPL-offset/feedback-ref controls, delay sync styling, and calibration events', async () => {
    const slot = createDefaultLiveSlot();
    const el = new WsmLiveInspector();
    el.cfg = { ...slot.config, delayMs: 4.2, gainDb: 3, invertPolarity: true, splOffsetDb: 102 };
    el.liveSlot = undefined;
    el.canDeleteSlot = false;
    el.delayEstimate = {
      delaySamples: 202,
      subsampleDelaySamples: 202,
      delayMs: 4.25,
      peakAmplitude: 0.9,
      polarity: 1,
    };
    el.savedCalibrations = [
      {
        id: 'cal-1',
        name: 'ECM8000',
        pointCount: 2,
        text: '20 0.0\n20000 0.0\n',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    el.activeCalibrationId = 'cal-1';

    const events: Array<{ type: string; detail: unknown }> = [];
    for (const type of [
      'reset-averaging',
      'update-measurement-config',
      'select-calibration',
      'delete-calibration',
      'upload-calibration',
    ]) {
      el.addEventListener(type, (e: Event) => {
        events.push({ type, detail: (e as CustomEvent).detail });
      });
    }

    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.shadowRoot!.textContent).toContain('Live Measurement Settings');
    expect(el.shadowRoot!.querySelector('[data-testid="input-live-slot-name"]')).toBeNull();
    expect(el.shadowRoot!.querySelector('[data-testid="btn-delete-live-slot"]')).toBeNull();
    expect(el.shadowRoot!.querySelector('.wsm-pol-inv')).toBeNull();

    // Delay synced within 0.1 ms removes primary emphasis on Find & Apply Delay
    const delayBtn = el.shadowRoot!.querySelector('[data-testid="btn-apply-delay"]')!;
    expect(delayBtn.classList.contains('sbus-btn-primary')).toBe(false);

    // Reset Avg, Gain, Polarity, SPL Offset, Feedback Ref Role
    const resetBtn = Array.from(el.shadowRoot!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reset Avg',
    ) as HTMLButtonElement;
    resetBtn.click();

    const gainInput = el.shadowRoot!.querySelector('#wsm-input-gain-db') as HTMLInputElement;
    gainInput.value = '6.5';
    gainInput.dispatchEvent(new Event('change', { bubbles: true }));

    const polBtn = Array.from(el.shadowRoot!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Inverted'),
    ) as HTMLButtonElement;
    expect(polBtn.getAttribute('aria-pressed')).toBe('true');
    polBtn.click();

    const splOffsetInput = el.shadowRoot!.querySelector(
      '[data-testid="input-spl-offset-db"]',
    ) as HTMLInputElement;
    splOffsetInput.value = 'NaN';
    splOffsetInput.dispatchEvent(new Event('change', { bubbles: true }));
    splOffsetInput.value = '104.5';
    splOffsetInput.dispatchEvent(new Event('change', { bubbles: true }));

    const fbRefSel = el.shadowRoot!.querySelector(
      '[data-testid="select-feedback-ref-mode"]',
    ) as HTMLSelectElement;
    fbRefSel.value = 'playback-veto';
    fbRefSel.dispatchEvent(new Event('change', { bubbles: true }));

    // Calibrate SPL button toggles popover
    const calBtn = el.shadowRoot!.querySelector(
      '[data-testid="btn-calibrate-spl"]',
    ) as HTMLButtonElement;
    const calPop = el.shadowRoot!.querySelector('wsm-spl-calibrator-popover')!;
    const popSpy = vi.spyOn(calPop, 'toggle');
    calBtn.click();
    expect(popSpy).toHaveBeenCalledWith(calBtn);

    // Calibration selector controls bubble out
    const calSelector = el.shadowRoot!.querySelector('wsm-calibration-selector')!;
    await (calSelector as { updateComplete: Promise<boolean> }).updateComplete;
    const calSel = calSelector.shadowRoot!.querySelector(
      '[data-testid="select-calibration-curve"]',
    ) as HTMLSelectElement;
    calSel.value = '';
    calSel.dispatchEvent(new Event('change', { bubbles: true }));
    (
      calSelector.shadowRoot!.querySelector(
        'button[title="Delete selected calibration curve"]',
      ) as HTMLButtonElement
    ).click();

    expect(events).toEqual([
      { type: 'reset-averaging', detail: null },
      { type: 'update-measurement-config', detail: { partial: { gainDb: 6.5 } } },
      { type: 'update-measurement-config', detail: { partial: { invertPolarity: false } } },
      { type: 'update-measurement-config', detail: { partial: { splOffsetDb: 104.5 } } },
      {
        type: 'update-measurement-config',
        detail: { partial: { feedbackRefMode: 'playback-veto' } },
      },
      { type: 'select-calibration', detail: { calibrationId: null } },
      { type: 'delete-calibration', detail: { calibrationId: 'cal-1' } },
    ]);
  });

  it('propagates headroom meter CLIP/LOW/OFF states and hardware advanced Ref override events', async () => {
    const slot = createDefaultLiveSlot();
    const el = new WsmLiveInspector();
    el.cfg = { ...slot.config, gainDb: 0 };
    el.liveSlot = slot;
    el.audioInputMode = 'hardware';
    el.availableChannels = 4;
    el.globalReferenceChannel = -1;
    el.showAdvanced = true;
    el.levels = {
      levelsDb: {
        A: { Fast: 85, Slow: 84, Impulse: 87, Leq: 83 },
        C: { Fast: 88, Slow: 87, Impulse: 90, Leq: 86 },
        Z: { Fast: 90, Slow: 89, Impulse: 92, Leq: 88 },
      },
      peaksDb: { A: 99, C: 99.6, Z: 99.8 },
      referenceRmsDb: -54,
      referencePeakDb: -48,
      splOffsetDb: 100,
      inputRmsDbFs: -2.0,
      inputPeakDbFs: -0.2,
    };

    const events: Array<{ type: string; detail: unknown }> = [];
    for (const type of ['update-slot-meta', 'update-measurement-config']) {
      el.addEventListener(type, (e: Event) => {
        events.push({ type, detail: (e as CustomEvent).detail });
      });
    }

    document.body.appendChild(el);
    await el.updateComplete;

    const meterStrip = el.shadowRoot!.querySelector('wsm-dbfs-meter-strip')!;
    await (meterStrip as { updateComplete: Promise<boolean> }).updateComplete;
    expect(
      meterStrip
        .shadowRoot!.querySelector('[data-testid="meter-meas-in-clip"]')
        ?.textContent?.trim(),
    ).toBe('CLIP');
    expect(
      meterStrip
        .shadowRoot!.querySelector('[data-testid="meter-ref-in-clip"]')
        ?.textContent?.trim(),
    ).toBe('LOW');

    // Disconnected hardware switches both meters to OFF / — dB
    el.isHardwareDisconnected = true;
    await el.updateComplete;
    await (meterStrip as { updateComplete: Promise<boolean> }).updateComplete;
    expect(
      meterStrip
        .shadowRoot!.querySelector('[data-testid="meter-meas-in-clip"]')
        ?.textContent?.trim(),
    ).toBe('OFF');
    expect(
      meterStrip
        .shadowRoot!.querySelector('[data-testid="meter-meas-in-rms"]')
        ?.textContent?.trim(),
    ).toBe('— dB');

    // Advanced settings in hardware mode exposes Ref Channel Override + transform controls
    const adv = el.shadowRoot!.querySelector('wsm-advanced-settings')!;
    await (adv as { updateComplete: Promise<boolean> }).updateComplete;
    const refOverride = adv.shadowRoot!.querySelector(
      '[data-testid="select-live-slot-ref-channel"]',
    ) as HTMLSelectElement;
    expect(refOverride).not.toBeNull();
    expect(refOverride.options[0].textContent).toContain('Internal Gen');
    refOverride.value = '2';
    refOverride.dispatchEvent(new Event('change', { bubbles: true }));

    const fftSel = adv.shadowRoot!.querySelector(
      '[data-testid="select-fft-size"]',
    ) as HTMLSelectElement;
    fftSel.value = '8192';
    fftSel.dispatchEvent(new Event('change', { bubbles: true }));

    const smoothSel = adv.shadowRoot!.querySelector(
      '[data-testid="select-smoothing"]',
    ) as HTMLSelectElement;
    smoothSel.value = '1/6';
    smoothSel.dispatchEvent(new Event('change', { bubbles: true }));

    expect(events).toEqual([
      { type: 'update-slot-meta', detail: { partial: { referenceChannel: 2 } } },
      { type: 'update-measurement-config', detail: { partial: { fftSize: 8192 } } },
      { type: 'update-measurement-config', detail: { partial: { octaveSmoothing: '1/6' } } },
    ]);
  });
});
