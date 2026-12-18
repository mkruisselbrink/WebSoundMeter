// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../../domain/sources/live-slot.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import { WsmLiveMicsCard } from './wsm-live-mics-card.js';

describe('WsmLiveMicsCard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders multi-slot SPL warn/limit badges, simulator/hardware selectors, and emits card & slot actions', async () => {
    const slot1 = { ...createDefaultLiveSlot(), id: 'slot-1', name: 'FOH Main' };
    const slot2 = { ...createDefaultLiveSlot(), id: 'slot-2', name: 'Stage Wedge' };

    const frame1 = {
      ...createSkeletonLiveFrame(slot1),
      levels: {
        levelsDb: {
          A: { Fast: 95, Slow: 94, Impulse: 98, Leq: 93 },
          C: { Fast: 99, Slow: 98, Impulse: 101, Leq: 97 },
          Z: { Fast: 100, Slow: 99, Impulse: 102, Leq: 98 },
        },
        peaksDb: { A: 103, C: 106, Z: 108 },
        rollingLeq: {
          leq1m: { A: 93, C: 97, Z: 98 },
          leq5m: { A: 92.8, C: 96.8, Z: 97.8 },
          leq15m: { A: 92.5, C: 96.5, Z: 97.5 },
          leq60m: { A: 92.1, C: 96.1, Z: 97.1 },
          cMinusALeq1mDb: 4,
        },
        referenceRmsDb: -18,
        referencePeakDb: -6,
        splOffsetDb: 100,
      },
    };
    const frame2 = {
      ...createSkeletonLiveFrame(slot2),
      levels: {
        ...frame1.levels,
        levelsDb: {
          A: { Fast: 104, Slow: 103, Impulse: 106, Leq: 102 },
          C: { Fast: 107, Slow: 106, Impulse: 109, Leq: 105 },
          Z: { Fast: 108, Slow: 107, Impulse: 110, Leq: 106 },
        },
        rollingLeq: {
          leq1m: { A: 102, C: 105, Z: 106 },
          leq5m: { A: 101.8, C: 104.8, Z: 105.8 },
          leq15m: { A: 101.5, C: 104.5, Z: 105.5 },
          leq60m: { A: 101.1, C: 104.1, Z: 105.1 },
          cMinusALeq1mDb: 3,
        },
      },
    };

    const card = new WsmLiveMicsCard();
    card.audioInputMode = 'simulator';
    card.availableChannels = 4;
    card.globalReferenceChannel = 0;
    card.splWeighting = 'A';
    card.selectedSourceId = 'slot-1';
    card.liveSlots = [slot1, slot2];
    card.liveSources = [frame1, frame2];
    card.splAlertThresholds = {
      ...DEFAULT_SPL_ALERT_THRESHOLDS,
      enabled: true,
      metric: 'LAF',
      warningDb: 94,
      limitDb: 102,
    };
    card.mixerWatchEnabled = true;
    card.mixerWatchChannelCount = 8;

    const events: Array<{ type: string; detail: unknown }> = [];
    for (const type of [
      'open-mixer-watch',
      'prefetch-mixer-watch',
      'add-live-slot',
      'select-slot',
      'delete-slot',
      'toggle-slot-visibility',
      'update-slot-meta',
      'update-slot-config',
    ]) {
      card.addEventListener(type, (e: Event) => {
        events.push({ type, detail: (e as CustomEvent).detail });
      });
    }

    document.body.appendChild(card);
    await card.updateComplete;

    const row1 = card.shadowRoot!.querySelector('[data-testid="show-mic-slot-1"]')!;
    const row2 = card.shadowRoot!.querySelector('[data-testid="show-mic-slot-2"]')!;
    expect(row1.classList.contains('selected')).toBe(true);
    expect(row1.querySelector('.show-mic-spl-badge.warn')?.textContent).toContain('▲');
    expect(row2.querySelector('.show-mic-spl-badge.limit')?.textContent).toContain('◆');

    // Card header actions
    const mixerBtn = card.shadowRoot!.querySelector(
      '[data-testid="btn-open-mixer-watch"]',
    ) as HTMLButtonElement;
    expect(mixerBtn.textContent).toContain('Mixer (8)');
    mixerBtn.dispatchEvent(new Event('pointerenter'));
    mixerBtn.click();
    (
      card.shadowRoot!.querySelector('[data-testid="btn-show-add-meas"]') as HTMLButtonElement
    ).click();

    // Row actions
    (row2 as HTMLElement).click();
    const visCb = row2.querySelector('input[type="checkbox"]') as HTMLInputElement;
    visCb.checked = false;
    visCb.dispatchEvent(new Event('change', { bubbles: true }));

    (row2.querySelector('button[title="Remove Stage Wedge"]') as HTMLButtonElement).click();

    const gainInp = row1.querySelector(
      '[data-testid="input-show-gain-slot-1"]',
    ) as HTMLInputElement;
    gainInp.value = '6';
    gainInp.dispatchEvent(new Event('change', { bubbles: true }));

    const fbSel = row1.querySelector('[data-testid="select-fb-mode-slot-1"]') as HTMLSelectElement;
    fbSel.value = 'monitor-sensitive';
    fbSel.dispatchEvent(new Event('change', { bubbles: true }));

    const simSel = row1.querySelector(
      '[data-testid="select-show-sim-preset-slot-1"]',
    ) as HTMLSelectElement;
    simSel.value = 'feedback-ring-demo';
    simSel.dispatchEvent(new Event('change', { bubbles: true }));

    expect(events).toEqual([
      { type: 'prefetch-mixer-watch', detail: null },
      { type: 'open-mixer-watch', detail: null },
      { type: 'add-live-slot', detail: null },
      { type: 'select-slot', detail: { slotId: 'slot-2' } },
      { type: 'toggle-slot-visibility', detail: { slotId: 'slot-2', visible: false } },
      { type: 'delete-slot', detail: { slotId: 'slot-2' } },
      { type: 'update-slot-config', detail: { slotId: 'slot-1', partial: { gainDb: 6 } } },
      {
        type: 'update-slot-config',
        detail: { slotId: 'slot-1', partial: { feedbackMode: 'monitor-sensitive' } },
      },
      {
        type: 'update-slot-meta',
        detail: { slotId: 'slot-1', partial: { simulatorPreset: 'feedback-ring-demo' } },
      },
    ]);

    // Hardware mode renders channel routing selects
    card.audioInputMode = 'hardware';
    await card.updateComplete;
    const measSel = card.shadowRoot!.querySelector(
      '[data-testid="select-show-meas-ch-slot-1"]',
    ) as HTMLSelectElement;
    measSel.value = '3';
    measSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(events.at(-1)).toEqual({
      type: 'update-slot-meta',
      detail: { slotId: 'slot-1', partial: { measurementChannel: 3 } },
    });
  });
});
