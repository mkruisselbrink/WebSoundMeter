// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import './web-sound-meter-app.js';

describe('WebSoundMeterApp lifecycle', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not schedule idlePrefetch timers when disconnected before firstUpdated completes', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        onmessage = null;
        postMessage = vi.fn();
        terminate = vi.fn();
      },
    );

    const setTimeoutSpy = vi.spyOn(window, 'setTimeout');
    const requestIdleSpy =
      typeof window.requestIdleCallback === 'function'
        ? vi.spyOn(window, 'requestIdleCallback')
        : null;

    const app = document.createElement('web-sound-meter-app');
    const callsBeforeTimeout = setTimeoutSpy.mock.calls.length;
    const callsBeforeIdle = requestIdleSpy?.mock.calls.length ?? 0;

    document.body.appendChild(app);
    // Detach immediately before Lit's microtask update finishes `firstUpdated()`
    app.remove();
    await (app as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    await Promise.resolve();

    const prefetchSetTimeoutCalls = setTimeoutSpy.mock.calls
      .slice(callsBeforeTimeout)
      .filter((call) => call[1] === 1500);
    expect(prefetchSetTimeoutCalls).toHaveLength(0);
    if (requestIdleSpy) {
      expect(requestIdleSpy.mock.calls.length).toBe(callsBeforeIdle);
    }
  });
});
