// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { LAZY_LOAD_FALLBACK_MESSAGE, resetLazyLoadCacheForTests } from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../domain/sources/live-slot.js';
import type { WebSoundMeterApp } from './web-sound-meter-app.js';
import './web-sound-meter-app.js';

function stubWorkerAndCanvas(matchesMobile: boolean = false): void {
  vi.stubGlobal(
    'Worker',
    class {
      onmessage = null;
      postMessage = vi.fn();
      terminate = vi.fn();
    },
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('679px') ? matchesMobile : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

async function flushMicrotasks(rounds: number = 6): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

describe('WebSoundMeterApp lifecycle & resilient lazy loading', () => {
  beforeEach(() => {
    resetLazyLoadCacheForTests();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const el of Array.from(document.body.children)) {
      el.remove();
    }
    document.body.innerHTML = '';
    resetLazyLoadCacheForTests();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not schedule idlePrefetch timers when disconnected before firstUpdated completes', async () => {
    stubWorkerAndCanvas(false);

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
      .filter((call) => call[1] === 2000 || call[1] === 1500);
    expect(prefetchSetTimeoutCalls).toHaveLength(0);
    if (requestIdleSpy) {
      expect(requestIdleSpy.mock.calls.length).toBe(callsBeforeIdle);
    }
  });

  it('renders Show-mode loading skeleton while mobile Show chunk is pending, then mounts <wsm-mobile-show-deck>', async () => {
    stubWorkerAndCanvas(true);
    let resolveShow!: (value: unknown) => void;
    const mobileLoader = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveShow = resolve;
        }),
    );

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    app.lazyLoaders = {
      'wsm-mobile-show-deck': mobileLoader,
      'wsm-show-sidebar': vi.fn(async () => ({})),
    };
    document.body.appendChild(app);
    await app.updateComplete;

    app.workspace.switchWorkspaceMode('show');
    await app.updateComplete;

    expect(mobileLoader).toHaveBeenCalledTimes(1);
    const skeleton = app.shadowRoot!.querySelector('[data-testid="show-loading-skeleton"]');
    expect(skeleton).not.toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).toBeNull();

    resolveShow({});
    await flushMicrotasks(10);
    await app.updateComplete;

    expect(app.shadowRoot!.querySelector('[data-testid="show-loading-skeleton"]')).toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).not.toBeNull();
  });

  it('prefetches only active viewport Show chunk and EQ inspector only when an EQ source exists, plus hover modals', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(false);

    const calls: string[] = [];
    const loaders = {
      'wsm-show-sidebar': vi.fn(async () => {
        calls.push('wsm-show-sidebar');
      }),
      'wsm-mobile-show-deck': vi.fn(async () => {
        calls.push('wsm-mobile-show-deck');
      }),
      'wsm-eq-inspector': vi.fn(async () => {
        calls.push('wsm-eq-inspector');
      }),
      'wsm-mixer-watch-modal': vi.fn(async () => {
        calls.push('wsm-mixer-watch-modal');
      }),
      'sbus-help-modal': vi.fn(async () => {
        calls.push('sbus-help-modal');
      }),
    };

    // 1. Desktop Tuning without EQ sources: only prefetches wsm-show-sidebar
    const desktopApp = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    desktopApp.lazyLoaders = loaders;
    document.body.appendChild(desktopApp);
    await desktopApp.updateComplete;
    expect(desktopApp.workspace.workspaceMode).toBe('tuning');
    expect(calls).toEqual([]);

    await vi.advanceTimersByTimeAsync(2500);
    expect(calls).toEqual(['wsm-show-sidebar']);

    // Hovering Help button prefetches sbus-help-modal
    const topbar = desktopApp.shadowRoot!.querySelector('wsm-topbar');
    const helpBtn = topbar!.shadowRoot!.querySelector('[data-testid="btn-help"]')!;
    helpBtn.dispatchEvent(new Event('pointerenter'));
    await flushMicrotasks();
    expect(calls).toEqual(['wsm-show-sidebar', 'sbus-help-modal']);

    // Hovering Mixer Watch triggers prefetch-mixer-watch -> prefetches wsm-mixer-watch-modal
    const tuningSidebar = desktopApp.shadowRoot!.querySelector('wsm-tuning-sidebar')!;
    tuningSidebar.dispatchEvent(
      new CustomEvent('prefetch-mixer-watch', { bubbles: true, composed: true }),
    );
    await flushMicrotasks();
    expect(calls).toEqual(['wsm-show-sidebar', 'sbus-help-modal', 'wsm-mixer-watch-modal']);

    // 2. Mobile viewport with an EQ source: prefetches wsm-mobile-show-deck + wsm-eq-inspector
    document.body.innerHTML = '';
    resetLazyLoadCacheForTests();
    calls.length = 0;
    stubWorkerAndCanvas(true);

    const mobileApp = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    mobileApp.lazyLoaders = loaders;
    mobileApp.sourceStore.addVirtualEqSource();
    document.body.appendChild(mobileApp);
    await mobileApp.updateComplete;

    await vi.advanceTimersByTimeAsync(2500);
    expect(calls).toEqual(['wsm-mobile-show-deck', 'wsm-eq-inspector']);
  });

  it('prevents 25 Hz retry storms & unhandled rejections when Show chunk rejects, rendering fallback and retrying cleanly', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(true);

    const unhandledRejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandledRejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      let shouldFail = true;
      const showLoader = vi.fn(async () => {
        if (shouldFail) {
          throw new Error('offline chunk 404');
        }
        return {};
      });

      const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
      app.lazyLoaders = {
        'wsm-mobile-show-deck': showLoader,
      };
      document.body.appendChild(app);
      await app.updateComplete;

      // Switch to mobile Show mode -> loader fails initially + 2 retries (total 3 attempts)
      app.workspace.switchWorkspaceMode('show');
      await app.updateComplete;
      await vi.advanceTimersByTimeAsync(2000);
      await flushMicrotasks(10);
      await app.updateComplete;

      expect(showLoader).toHaveBeenCalledTimes(3);
      expect(unhandledRejections).toEqual([]);

      const fallback = app.shadowRoot!.querySelector('[data-testid="show-load-fallback"]');
      expect(fallback).not.toBeNull();
      expect(fallback!.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

      // Simulate 50 consecutive 25 Hz store ticks (2 seconds of live frames):
      // must NOT trigger any new import attempts or unhandled rejections
      const slot = createDefaultLiveSlot();
      for (let i = 0; i < 50; i++) {
        app.sourceStore.setLiveFrames([createSkeletonLiveFrame(slot)]);
        await app.updateComplete;
      }
      expect(showLoader).toHaveBeenCalledTimes(3);
      expect(unhandledRejections).toEqual([]);

      // Click Retry after chunk becomes reachable -> recovers cleanly
      shouldFail = false;
      const retryBtn = fallback!.querySelector(
        '[data-testid="lazy-retry-btn"]',
      ) as HTMLButtonElement;
      expect(retryBtn).not.toBeNull();
      retryBtn.click();
      await flushMicrotasks(10);
      await app.updateComplete;

      expect(showLoader).toHaveBeenCalledTimes(4);
      expect(app.shadowRoot!.querySelector('[data-testid="show-load-fallback"]')).toBeNull();
      expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).not.toBeNull();
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('wires vite:preloadError to update-ready banner indicator and reload fallback', async () => {
    stubWorkerAndCanvas(false);
    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    const topbar = app.shadowRoot!.querySelector('wsm-topbar')!;
    const helpBtn = topbar.shadowRoot!.querySelector('[data-testid="btn-help"]')!;
    expect(helpBtn.getAttribute('data-update-ready')).toBe('false');

    const preloadEvent = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(preloadEvent);
    expect(preloadEvent.defaultPrevented).toBe(true);

    await app.updateComplete;
    await (topbar as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    expect(helpBtn.getAttribute('data-update-ready')).toBe('true');

    const flushSpy = vi.spyOn(app.audio, 'flushPendingPersistence');
    const reloadSpy = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload: reloadSpy });

    const helpModal = app.shadowRoot!.querySelector('sbus-help-modal')!;
    helpModal.dispatchEvent(new CustomEvent('apply-app-update', { bubbles: true, composed: true }));
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});
