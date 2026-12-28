// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveControllerHost } from 'lit';
import type * as LazyLoadModule from 'stagebus/ui/lazy-load';
import {
  clearLazyLoadEntry,
  LAZY_LOAD_FALLBACK_MESSAGE,
  type LazyElementControllerOptions,
} from 'stagebus/ui/lazy-load';
import { PRELOAD_OFFLINE_MESSAGE } from 'stagebus/ui/controllers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../domain/sources/live-slot.js';
import type { WebSoundMeterApp } from './web-sound-meter-app.js';

const mockLazyLoaders = new Map<string, () => Promise<unknown>>();

vi.mock('stagebus/ui/lazy-load', async (importOriginal) => {
  const actual = await importOriginal<typeof LazyLoadModule>();
  class TestLazyElementController<
    K extends string = string,
  > extends actual.LazyElementController<K> {
    constructor(host: ReactiveControllerHost, options: LazyElementControllerOptions<K> = {}) {
      const wrappedLoaders: Partial<Record<K, () => Promise<unknown>>> = {};
      if (options.loaders) {
        for (const [key, origLoader] of Object.entries(options.loaders) as Array<
          [K, (() => Promise<unknown>) | undefined]
        >) {
          if (!origLoader) continue;
          wrappedLoaders[key] = () => {
            const override = mockLazyLoaders.get(key);
            return override ? override() : origLoader();
          };
        }
      }
      super(host, { ...options, loaders: wrappedLoaders });
    }
  }
  return {
    ...actual,
    LazyElementController: TestLazyElementController,
  };
});

await import('./web-sound-meter-app.js');

const LAZY_KEYS = [
  'wsm-show-sidebar',
  'wsm-mobile-show-deck',
  'wsm-mixer-watch-modal',
  'sbus-help-modal',
  'wsm-eq-inspector',
  'wsm-advanced-settings',
] as const;

function clearAllLazyEntries(): void {
  for (const key of LAZY_KEYS) {
    clearLazyLoadEntry(key);
  }
}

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
    mockLazyLoaders.clear();
    clearAllLazyEntries();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const el of Array.from(document.body.children)) {
      el.remove();
    }
    document.body.innerHTML = '';
    mockLazyLoaders.clear();
    clearAllLazyEntries();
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
    mockLazyLoaders.set('wsm-mobile-show-deck', mobileLoader);
    mockLazyLoaders.set(
      'wsm-show-sidebar',
      vi.fn(() => import('../features/show/wsm-show-sidebar.js')),
    );

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    app.workspace.switchWorkspaceMode('show');
    await app.updateComplete;

    expect(mobileLoader).toHaveBeenCalledTimes(1);
    const skeleton = app.shadowRoot!.querySelector('[data-testid="show-loading-skeleton"]');
    expect(skeleton).not.toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).toBeNull();

    resolveShow(await import('../features/show/wsm-mobile-show-deck.js'));
    await flushMicrotasks(10);
    await app.updateComplete;

    expect(app.shadowRoot!.querySelector('[data-testid="show-loading-skeleton"]')).toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).not.toBeNull();
  });

  it('prefetches only active viewport Show chunk and EQ inspector only when an EQ source exists, plus hover modals', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(false);

    const calls: string[] = [];
    const registerMockLoaders = () => {
      mockLazyLoaders.set(
        'wsm-show-sidebar',
        vi.fn(async () => {
          calls.push('wsm-show-sidebar');
          return import('../features/show/wsm-show-sidebar.js');
        }),
      );
      mockLazyLoaders.set(
        'wsm-mobile-show-deck',
        vi.fn(async () => {
          calls.push('wsm-mobile-show-deck');
          return import('../features/show/wsm-mobile-show-deck.js');
        }),
      );
      mockLazyLoaders.set(
        'wsm-eq-inspector',
        vi.fn(async () => {
          calls.push('wsm-eq-inspector');
          return import('../features/tuning/inspectors/eq/wsm-eq-inspector.js');
        }),
      );
      mockLazyLoaders.set(
        'wsm-mixer-watch-modal',
        vi.fn(async () => {
          calls.push('wsm-mixer-watch-modal');
          return import('../features/mixer-watch/wsm-mixer-watch-modal.js');
        }),
      );
      mockLazyLoaders.set(
        'sbus-help-modal',
        vi.fn(async () => {
          calls.push('sbus-help-modal');
          return import('stagebus/define/sbus-help-modal');
        }),
      );
    };
    registerMockLoaders();

    // 1. Desktop Tuning without EQ sources: only prefetches wsm-show-sidebar
    const desktopApp = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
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

    // 2. Mobile viewport with an EQ source: prefetches wsm-mobile-show-deck + WsmTuningSidebar-owned wsm-eq-inspector
    document.body.innerHTML = '';
    clearAllLazyEntries();
    calls.length = 0;
    stubWorkerAndCanvas(true);

    const mobileApp = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    mobileApp.sourceStore.authored.addEq();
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
        return import('../features/show/wsm-mobile-show-deck.js');
      });
      mockLazyLoaders.set('wsm-mobile-show-deck', showLoader);

      const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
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
        app.sourceStore.live.setFrames([createSkeletonLiveFrame(slot)]);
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
      await vi.advanceTimersByTimeAsync(50);
      await flushMicrotasks(10);
      await app.updateComplete;

      expect(showLoader).toHaveBeenCalledTimes(4);
      expect(app.shadowRoot!.querySelector('[data-testid="show-load-fallback"]')).toBeNull();
      expect(app.shadowRoot!.querySelector('wsm-mobile-show-deck')).not.toBeNull();
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('wires vite:preloadError without preventDefault to update-ready banner, Help fallback message, and offline preload message', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(false);
    mockLazyLoaders.set(
      'sbus-help-modal',
      vi.fn(async () => {
        throw new Error('stale help chunk 404');
      }),
    );

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    const topbar = app.shadowRoot!.querySelector('wsm-topbar')!;
    const helpBtn = topbar.shadowRoot!.querySelector('[data-testid="btn-help"]')!;
    expect(helpBtn.getAttribute('data-update-ready')).toBe('false');

    // Online vite:preloadError must NOT call preventDefault() so Vite rethrows into LazyElementController
    const preloadEvent = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(preloadEvent);
    expect(preloadEvent.defaultPrevented).toBe(false);

    await app.updateComplete;
    await (topbar as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    expect(helpBtn.getAttribute('data-update-ready')).toBe('true');

    // Dismissible SW update banner renders alongside the topbar dot and keeps help dot active after dismissal
    const swBanner = app.shadowRoot!.querySelector('[data-testid="wsm-sw-update-banner"]');
    expect(swBanner).not.toBeNull();
    const dismissBtn = app.shadowRoot!.querySelector(
      '[data-testid="wsm-sw-dismiss-btn"]',
    ) as HTMLButtonElement;
    expect(dismissBtn).not.toBeNull();
    dismissBtn.click();
    await app.updateComplete;
    expect(app.shadowRoot!.querySelector('[data-testid="wsm-sw-update-banner"]')).toBeNull();
    expect(helpBtn.getAttribute('data-update-ready')).toBe('true');

    // A subsequent online preload error re-surfaces the update banner and Update now triggers reload
    window.dispatchEvent(new CustomEvent('vite:preloadError', { cancelable: true }));
    await app.updateComplete;
    expect(app.shadowRoot!.querySelector('[data-testid="wsm-sw-update-banner"]')).not.toBeNull();

    // Opening Help when loader fails & swUpdateReady is true renders "Apply update & reload" fallback
    (helpBtn as HTMLButtonElement).click();
    await app.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    await flushMicrotasks(10);
    await app.updateComplete;

    const helpFallback = app.shadowRoot!.querySelector('[data-testid="help-modal-load-fallback"]')!;
    expect(helpFallback).not.toBeNull();
    expect(helpFallback.textContent).toContain('Apply update & reload');

    const flushSpy = vi.spyOn(app.audio, 'flushPendingPersistence');
    const reloadSpy = vi.fn();
    vi.stubGlobal('location', {
      ...window.location,
      href: window.location.href,
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash,
      reload: reloadSpy,
    });

    // Clicking Reload in fallback invokes shellWindow.applyServiceWorkerUpdate()
    (helpFallback.querySelector('[data-testid="lazy-reload-btn"]') as HTMLButtonElement).click();
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Clicking Update now in the SW update banner also invokes shellWindow.applyServiceWorkerUpdate()
    (
      app.shadowRoot!.querySelector('[data-testid="wsm-sw-update-btn"]') as HTMLButtonElement
    ).click();
    expect(flushSpy).toHaveBeenCalledTimes(2);
    expect(reloadSpy).toHaveBeenCalledTimes(2);
  });

  it('sets preloadErrorOffline and renders PRELOAD_OFFLINE_MESSAGE when vite:preloadError fires offline', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(false);
    vi.stubGlobal('navigator', { onLine: false });
    mockLazyLoaders.set(
      'wsm-show-sidebar',
      vi.fn(async () => {
        throw new Error('offline chunk');
      }),
    );

    const offlineApp = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(offlineApp);
    await offlineApp.updateComplete;

    window.dispatchEvent(new CustomEvent('vite:preloadError', { cancelable: true }));
    offlineApp.workspace.switchWorkspaceMode('show');
    await offlineApp.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    await flushMicrotasks(10);
    await offlineApp.updateComplete;

    const offlineTopbar = offlineApp.shadowRoot!.querySelector('wsm-topbar')!;
    expect(
      offlineTopbar
        .shadowRoot!.querySelector('[data-testid="btn-help"]')!
        .getAttribute('data-update-ready'),
    ).toBe('false');
    const offlineFallback = offlineApp.shadowRoot!.querySelector(
      '[data-testid="show-load-fallback"]',
    );
    expect(offlineFallback).not.toBeNull();
    expect(offlineFallback!.textContent).toContain(PRELOAD_OFFLINE_MESSAGE);

    const offlineBanner = offlineApp.shadowRoot!.querySelector(
      '[data-testid="wsm-preload-offline-banner"]',
    ) as (HTMLElement & { message?: string }) | null;
    expect(offlineBanner).not.toBeNull();
    expect(offlineBanner!.message).toContain('offline');
    expect(offlineApp.shadowRoot!.querySelector('[data-testid="wsm-sw-update-banner"]')).toBeNull();

    // Reconnecting online clears the preload-offline banner
    vi.stubGlobal('navigator', { onLine: true });
    window.dispatchEvent(new Event('online'));
    await offlineApp.updateComplete;
    expect(
      offlineApp.shadowRoot!.querySelector('[data-testid="wsm-preload-offline-banner"]'),
    ).toBeNull();
  });

  it('loads and opens <wsm-mixer-watch-modal> on mixerWatch.openModal() without hover in mobile Show mode and handles fallback + Retry', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(true);

    let shouldFail = true;
    const mixerLoader = vi.fn(async () => {
      if (shouldFail) throw new Error('mixer chunk 404');
      return import('../features/mixer-watch/wsm-mixer-watch-modal.js');
    });
    mockLazyLoaders.set(
      'wsm-mobile-show-deck',
      vi.fn(() => import('../features/show/wsm-mobile-show-deck.js')),
    );
    mockLazyLoaders.set('wsm-mixer-watch-modal', mixerLoader);

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    app.workspace.switchWorkspaceMode('show');
    await flushMicrotasks(6);
    await app.updateComplete;

    // Even in mobile Show mode where live source ticks are suppressed, openModal() must trigger lazy load
    app.mixerWatch.openModal();
    await app.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    await flushMicrotasks(10);
    await app.updateComplete;

    expect(mixerLoader).toHaveBeenCalledTimes(3);
    const fallback = app.shadowRoot!.querySelector('[data-testid="mixer-watch-load-fallback"]');
    expect(fallback).not.toBeNull();
    expect(fallback!.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    shouldFail = false;
    (fallback!.querySelector('[data-testid="lazy-retry-btn"]') as HTMLButtonElement).click();
    await flushMicrotasks(10);
    await app.updateComplete;

    expect(mixerLoader).toHaveBeenCalledTimes(4);
    expect(app.shadowRoot!.querySelector('[data-testid="mixer-watch-load-fallback"]')).toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-mixer-watch-modal')).not.toBeNull();
  });

  it('loads <wsm-mixer-watch-modal> on mixerWatch.openModal() while desktop audio is paused', async () => {
    stubWorkerAndCanvas(false);
    const mixerLoader = vi.fn(() => import('../features/mixer-watch/wsm-mixer-watch-modal.js'));
    mockLazyLoaders.set('wsm-mixer-watch-modal', mixerLoader);

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    await app.audio.togglePause();
    await app.updateComplete;
    expect(app.audio.isPaused).toBe(true);
    expect(mixerLoader).not.toHaveBeenCalled();

    app.mixerWatch.openModal();
    await app.updateComplete;
    await flushMicrotasks(6);
    await app.updateComplete;

    expect(mixerLoader).toHaveBeenCalledTimes(1);
    const modal = app.shadowRoot!.querySelector('wsm-mixer-watch-modal');
    expect(modal).not.toBeNull();
  });

  it('renders desktop <wsm-show-sidebar> skeleton, fallback + Retry, and <sbus-help-modal> fallback + Retry', async () => {
    vi.useFakeTimers();
    stubWorkerAndCanvas(false);

    let resolveShow!: (value: unknown) => void;
    let showAttempt = 0;
    const desktopShowLoader = vi.fn(() => {
      showAttempt += 1;
      if (showAttempt === 1) {
        return new Promise((resolve) => {
          resolveShow = resolve;
        });
      }
      if (showAttempt <= 4) {
        return Promise.reject(new Error('show sidebar chunk 404'));
      }
      return import('../features/show/wsm-show-sidebar.js');
    });

    let failHelp = true;
    const helpLoader = vi.fn(async () => {
      if (failHelp) throw new Error('help chunk 404');
      return import('stagebus/define/sbus-help-modal');
    });

    mockLazyLoaders.set('wsm-show-sidebar', desktopShowLoader);
    mockLazyLoaders.set('sbus-help-modal', helpLoader);

    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    // 1. Desktop Show skeleton while pending
    app.workspace.switchWorkspaceMode('show');
    await app.updateComplete;
    expect(app.shadowRoot!.querySelector('[data-testid="show-loading-skeleton"]')).not.toBeNull();
    expect(app.shadowRoot!.querySelector('wsm-show-sidebar')).toBeNull();
    resolveShow(await import('../features/show/wsm-show-sidebar.js'));
    await flushMicrotasks(6);
    await app.updateComplete;
    expect(app.shadowRoot!.querySelector('wsm-show-sidebar')).not.toBeNull();

    // 2. Desktop Show fallback + Retry when fresh cache entry fails
    clearAllLazyEntries();
    document.body.innerHTML = '';
    const appFail = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(appFail);
    await appFail.updateComplete;

    appFail.workspace.switchWorkspaceMode('show');
    await appFail.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    await flushMicrotasks(10);
    await appFail.updateComplete;

    const showFallback = appFail.shadowRoot!.querySelector('[data-testid="show-load-fallback"]');
    expect(showFallback).not.toBeNull();
    (showFallback!.querySelector('[data-testid="lazy-retry-btn"]') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(50);
    await flushMicrotasks(10);
    await appFail.updateComplete;
    expect(appFail.shadowRoot!.querySelector('[data-testid="show-load-fallback"]')).toBeNull();
    expect(appFail.shadowRoot!.querySelector('wsm-show-sidebar')).not.toBeNull();

    // 3. Help modal fallback + Retry
    const topbar = appFail.shadowRoot!.querySelector('wsm-topbar')!;
    (topbar.shadowRoot!.querySelector('[data-testid="btn-help"]') as HTMLButtonElement).click();
    await appFail.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    await flushMicrotasks(10);
    await appFail.updateComplete;

    const helpFallback = appFail.shadowRoot!.querySelector(
      '[data-testid="help-modal-load-fallback"]',
    );
    expect(helpFallback).not.toBeNull();
    failHelp = false;
    (helpFallback!.querySelector('[data-testid="lazy-retry-btn"]') as HTMLButtonElement).click();
    await flushMicrotasks(10);
    await appFail.updateComplete;
    expect(
      appFail.shadowRoot!.querySelector('[data-testid="help-modal-load-fallback"]'),
    ).toBeNull();
    expect(appFail.shadowRoot!.querySelector('sbus-help-modal')).not.toBeNull();
  });

  it('skips 25 Hz shell re-renders in mobile Show mode via sourcesSub selector', async () => {
    stubWorkerAndCanvas(true);
    mockLazyLoaders.set(
      'wsm-mobile-show-deck',
      vi.fn(() => import('../features/show/wsm-mobile-show-deck.js')),
    );
    const app = document.createElement('web-sound-meter-app') as WebSoundMeterApp;
    document.body.appendChild(app);
    await app.updateComplete;

    app.workspace.switchWorkspaceMode('show');
    await flushMicrotasks(6);
    await app.updateComplete;

    const requestUpdateSpy = vi.spyOn(app, 'requestUpdate');
    const slot = createDefaultLiveSlot();
    for (let i = 0; i < 25; i++) {
      app.sourceStore.live.setFrames([createSkeletonLiveFrame(slot)]);
    }
    await app.updateComplete;
    expect(requestUpdateSpy).not.toHaveBeenCalled();
  });
});
