// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultLiveSlot } from '../../../../domain/sources/live-slot.js';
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
});
