// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { lazyElement } from './lazy-element.js';

describe('lazyElement', () => {
  it('resolves immediately when the custom element tag is already defined', async () => {
    const tag = 'wsm-lazy-predefined-test';
    if (!customElements.get(tag)) {
      customElements.define(tag, class extends HTMLElement {});
    }
    const loader = vi.fn().mockResolvedValue({});
    await lazyElement(tag, loader);
    expect(loader).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent loads and clears pending state on rejection for retry', async () => {
    const tag = 'wsm-lazy-retry-test';
    let rejectFirst!: (err: Error) => void;
    const failingLoader = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectFirst = reject;
        }),
    );

    const p1 = lazyElement(tag, failingLoader);
    const p2 = lazyElement(tag, failingLoader);
    expect(failingLoader).toHaveBeenCalledTimes(1);

    rejectFirst(new Error('network blip'));
    await expect(p1).rejects.toThrow('network blip');
    await expect(p2).rejects.toThrow('network blip');

    const retryLoader = vi.fn().mockResolvedValue({});
    await lazyElement(tag, retryLoader);
    expect(retryLoader).toHaveBeenCalledTimes(1);
  });
});
