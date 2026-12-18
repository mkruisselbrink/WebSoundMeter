// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BroadbandLevelsSnapshot } from '../dsp/weighting-meters.js';
import './wsm-spl-calibrator-popover.js';
import type { WsmSplCalibratorPopover } from './wsm-spl-calibrator-popover.js';

function makeLevels(fastA: number, splOffsetDb: number): BroadbandLevelsSnapshot {
  const curve = { Fast: fastA, Slow: fastA, Impulse: fastA, Leq: fastA };
  return {
    levelsDb: { A: curve, C: curve, Z: curve },
    peaksDb: { A: fastA, C: fastA, Z: fastA },
    referenceRmsDb: -20,
    referencePeakDb: -12,
    splOffsetDb,
  };
}

describe('WsmSplCalibratorPopover', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('toggles open and closed on repeated trigger calls and syncs aria-expanded and data-open', async () => {
    const trigger = document.createElement('button');
    trigger.setAttribute('aria-expanded', 'false');
    const el = document.createElement('wsm-spl-calibrator-popover') as WsmSplCalibratorPopover;
    el.slotName = 'FOH Mic';
    el.splOffsetDb = 100;
    document.body.appendChild(trigger);
    document.body.appendChild(el);
    await el.updateComplete;

    const pop = el.shadowRoot?.querySelector('[popover]') as HTMLElement;
    expect(pop).not.toBeNull();

    el.toggle(trigger);
    expect(pop.hasAttribute('data-open')).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    el.toggle(trigger);
    expect(pop.hasAttribute('data-open')).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    el.toggle(trigger);
    expect(pop.hasAttribute('data-open')).toBe(true);
    el.remove();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('computes 94 dB calibration offset, emits update-measurement-config, and closes', async () => {
    const trigger = document.createElement('button');
    const el = document.createElement('wsm-spl-calibrator-popover') as WsmSplCalibratorPopover;
    el.slotName = 'FOH Mic';
    el.splOffsetDb = 100;
    // uncalibrated level = 74 - 100 = -26 dBFS -> 94 dB match => offset = 120 dB
    el.levels = makeLevels(74, 100);

    const onUpdate = vi.fn();
    el.addEventListener('update-measurement-config', (e) => onUpdate((e as CustomEvent).detail));

    document.body.appendChild(trigger);
    document.body.appendChild(el);
    await el.updateComplete;

    el.toggle(trigger);
    const cal94Btn = Array.from(el.shadowRoot?.querySelectorAll('button') ?? []).find((b) =>
      b.textContent?.includes('94 dB Cal'),
    ) as HTMLButtonElement;
    cal94Btn.click();

    expect(onUpdate).toHaveBeenCalledWith({ partial: { splOffsetDb: 120 } });
    const pop = el.shadowRoot?.querySelector('[popover]') as HTMLElement;
    expect(pop.hasAttribute('data-open')).toBe(false);
  });
});
