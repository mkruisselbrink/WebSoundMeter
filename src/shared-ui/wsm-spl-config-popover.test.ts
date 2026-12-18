// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import './wsm-spl-config-popover.js';
import type { WsmSplConfigPopover } from './wsm-spl-config-popover.js';

describe('WsmSplConfigPopover', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('toggles open/closed and dispatches spl-weighting-change and spl-time-change events', async () => {
    const trigger = document.createElement('button');
    trigger.setAttribute('aria-expanded', 'false');
    const el = document.createElement('wsm-spl-config-popover') as WsmSplConfigPopover;
    el.splWeighting = 'A';
    el.splTime = 'Fast';

    const onWeighting = vi.fn();
    const onTime = vi.fn();
    el.addEventListener('spl-weighting-change', (e) => onWeighting((e as CustomEvent).detail));
    el.addEventListener('spl-time-change', (e) => onTime((e as CustomEvent).detail));

    document.body.appendChild(trigger);
    document.body.appendChild(el);
    await el.updateComplete;

    el.toggle(trigger);
    const pop = el.shadowRoot?.querySelector('[popover]') as HTMLElement;
    expect(pop.hasAttribute('data-open')).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const wSelect = el.shadowRoot?.querySelector(
      '[data-testid="select-spl-weighting"]',
    ) as HTMLSelectElement;
    wSelect.value = 'C';
    wSelect.dispatchEvent(new Event('change', { bubbles: true }));

    const tSelect = el.shadowRoot?.querySelector('#wsm-select-spl-time') as HTMLSelectElement;
    tSelect.value = 'Slow';
    tSelect.dispatchEvent(new Event('change', { bubbles: true }));

    expect(onWeighting).toHaveBeenCalledWith({ weighting: 'C' });
    expect(onTime).toHaveBeenCalledWith({ time: 'Slow' });

    el.toggle(trigger);
    expect(pop.hasAttribute('data-open')).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    el.toggle(trigger);
    expect(pop.hasAttribute('data-open')).toBe(true);
    el.close();
    expect(pop.hasAttribute('data-open')).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
