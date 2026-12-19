// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveControllerHost } from 'lit';
import type * as LazyLoadModule from 'stagebus/ui/lazy-load';
import {
  clearLazyLoadEntry,
  LAZY_LOAD_FALLBACK_MESSAGE,
  type LazyElementControllerOptions,
} from 'stagebus/ui/lazy-load';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../../domain/sources/live-slot.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import type { TuningSidebarAudioTarget } from './wsm-tuning-sidebar.js';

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

await import('./inspectors/eq/wsm-eq-inspector.js');
const { WsmTuningSidebar } = await import('./wsm-tuning-sidebar.js');

function clearSidebarLazyEntries(): void {
  clearLazyLoadEntry('wsm-eq-inspector');
  clearLazyLoadEntry('wsm-advanced-settings');
}

describe('WsmTuningSidebar & Inspector Elements', () => {
  beforeEach(() => {
    mockLazyLoaders.clear();
    clearSidebarLazyEntries();
  });

  afterEach(() => {
    vi.useRealTimers();
    mockLazyLoaders.clear();
    clearSidebarLazyEntries();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('switches between Live, Stored, EQ (sbus-dsp-chain-editor), and Union inspectors via entity tree', async () => {
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.live.setFrames([
      {
        ...createSkeletonLiveFrame(slot),
        levels: {
          levelsDb: {
            A: { Fast: 82, Slow: 81, Impulse: 84, Leq: 80 },
            C: { Fast: 85, Slow: 84, Impulse: 87, Leq: 83 },
            Z: { Fast: 86, Slow: 85, Impulse: 88, Leq: 84 },
          },
          peaksDb: { A: 91, C: 93, Z: 95 },
          referenceRmsDb: -18,
          referencePeakDb: -6,
          splOffsetDb: 100,
        },
      },
    ]);

    let tuningAdvancedOpen = false;
    const setTuningAdvancedOpen = vi.fn((open: boolean) => {
      tuningAdvancedOpen = open;
    });
    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'tuning',
      layoutPreset: 'pa-triple',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      get tuningAdvancedOpen() {
        return tuningAdvancedOpen;
      },
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen,
      subscribe: () => () => {},
    };

    const audio: TuningSidebarAudioTarget = {
      getLiveSlots: () => [slot],
      getLiveSlot: () => slot,
      getSavedCalibrations: () => [],
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      selectCalibration: vi.fn(),
      deleteCalibration: vi.fn(),
      uploadCalibrationFile: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    };

    const mixerWatch: MixerWatchTarget = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    };

    const sidebar = new WsmTuningSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    // 1. Live inspector & headroom meter strip
    const liveInsp = sidebar.shadowRoot!.querySelector('wsm-live-inspector')!;
    expect(liveInsp).not.toBeNull();
    await (liveInsp as { updateComplete: Promise<boolean> }).updateComplete;
    const meterStrip = liveInsp.shadowRoot!.querySelector('wsm-dbfs-meter-strip')!;
    await (meterStrip as { updateComplete: Promise<boolean> }).updateComplete;
    expect(
      meterStrip.shadowRoot!.querySelector('[data-testid="meter-meas-in-rms"]')?.textContent,
    ).toContain('dB');

    (
      liveInsp.shadowRoot!.querySelector(
        '[data-testid="btn-toggle-advanced-meas"]',
      ) as HTMLButtonElement
    ).click();
    expect(setTuningAdvancedOpen).toHaveBeenCalledWith(true);

    // 2. Add Virtual EQ -> mounts wsm-eq-inspector containing sbus-dsp-chain-editor
    (sidebar.shadowRoot!.querySelector('[data-testid="btn-add-eq"]') as HTMLButtonElement).click();
    await sidebar.updateComplete;
    const eqInsp = sidebar.shadowRoot!.querySelector('wsm-eq-inspector')!;
    expect(eqInsp).not.toBeNull();
    await (eqInsp as { updateComplete: Promise<boolean> }).updateComplete;
    expect(eqInsp.shadowRoot!.querySelector('sbus-dsp-chain-editor')).not.toBeNull();

    // 3. Add Union -> mounts wsm-union-inspector
    (
      sidebar.shadowRoot!.querySelector('[data-testid="btn-add-union"]') as HTMLButtonElement
    ).click();
    await sidebar.updateComplete;
    expect(sidebar.shadowRoot!.querySelector('wsm-union-inspector')).not.toBeNull();
  });

  it('scrolls the newly added eq-band-N card into view after adding an EQ band through WsmTuningSidebar', async () => {
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.live.setFrames([createSkeletonLiveFrame(slot)]);

    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'tuning',
      layoutPreset: 'pa-triple',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    };

    const audio: TuningSidebarAudioTarget = {
      getLiveSlots: () => [slot],
      getLiveSlot: () => slot,
      getSavedCalibrations: () => [],
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      selectCalibration: vi.fn(),
      deleteCalibration: vi.fn(),
      uploadCalibrationFile: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    };

    const mixerWatch: MixerWatchTarget = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    };

    const sidebar = new WsmTuningSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    (sidebar.shadowRoot!.querySelector('[data-testid="btn-add-eq"]') as HTMLButtonElement).click();
    await sidebar.updateComplete;

    const eqInsp = sidebar.shadowRoot!.querySelector('wsm-eq-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await eqInsp.updateComplete;
    const editor = eqInsp.shadowRoot!.querySelector('sbus-dsp-chain-editor') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await editor.updateComplete;

    const initialCards = editor.shadowRoot!.querySelectorAll('[data-testid^="eq-band-"]');
    const initialCount = initialCards.length;
    expect(initialCount).toBeGreaterThan(0);

    const scrolledTargets: (string | null)[] = [];
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrolledTargets.push(this.getAttribute('data-testid'));
      if (typeof origScrollIntoView === 'function') {
        origScrollIntoView.call(this, arg);
      }
    });

    (
      editor.shadowRoot!.querySelector('[data-testid="btn-add-eq-band"]') as HTMLButtonElement
    ).click();

    await sidebar.updateComplete;
    await eqInsp.updateComplete;
    await editor.updateComplete;
    await Promise.resolve();

    const updatedCards = editor.shadowRoot!.querySelectorAll('[data-testid^="eq-band-"]');
    expect(updatedCards).toHaveLength(initialCount + 1);
    expect(scrolledTargets).toEqual([`eq-band-${initialCount}`]);
  });

  it('renders fallback and recovers on Retry without storming when EQ inspector loader rejects', async () => {
    vi.useFakeTimers();
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.live.setFrames([createSkeletonLiveFrame(slot)]);

    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'tuning',
      layoutPreset: 'pa-triple',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    };

    const audio: TuningSidebarAudioTarget = {
      getLiveSlots: () => [slot],
      getLiveSlot: () => slot,
      getSavedCalibrations: () => [],
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      selectCalibration: vi.fn(),
      deleteCalibration: vi.fn(),
      uploadCalibrationFile: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    };

    const mixerWatch: MixerWatchTarget = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    };

    let shouldFail = true;
    const eqLoader = vi.fn(async () => {
      if (shouldFail) throw new Error('chunk 404');
      return import('./inspectors/eq/wsm-eq-inspector.js');
    });
    mockLazyLoaders.set('wsm-eq-inspector', eqLoader);

    const sidebar = new WsmTuningSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    (sidebar.shadowRoot!.querySelector('[data-testid="btn-add-eq"]') as HTMLButtonElement).click();
    await sidebar.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await sidebar.updateComplete;

    expect(eqLoader).toHaveBeenCalledTimes(3);
    const fallback = sidebar.shadowRoot!.querySelector(
      '[data-testid="eq-inspector-load-fallback"]',
    );
    expect(fallback).not.toBeNull();
    expect(fallback!.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    // 25 Hz live ticks must not retry the failed loader
    for (let i = 0; i < 20; i++) {
      sources.live.setFrames([createSkeletonLiveFrame(slot)]);
      await sidebar.updateComplete;
    }
    expect(eqLoader).toHaveBeenCalledTimes(3);

    shouldFail = false;
    (fallback!.querySelector('[data-testid="lazy-retry-btn"]') as HTMLButtonElement).click();
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await sidebar.updateComplete;

    expect(eqLoader).toHaveBeenCalledTimes(4);
    expect(
      sidebar.shadowRoot!.querySelector('[data-testid="eq-inspector-load-fallback"]'),
    ).toBeNull();
    expect(sidebar.shadowRoot!.querySelector('wsm-eq-inspector')).not.toBeNull();
  });

  it('renders fallback for wsm-advanced-settings without 25 Hz retries and skips 25 Hz re-renders on static EQ inspection', async () => {
    vi.useFakeTimers();
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.live.setFrames([createSkeletonLiveFrame(slot)]);

    let tuningAdvancedOpen = true;
    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'tuning',
      layoutPreset: 'pa-triple',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      get tuningAdvancedOpen() {
        return tuningAdvancedOpen;
      },
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn((open: boolean) => {
        tuningAdvancedOpen = open;
      }),
      subscribe: () => () => {},
    };

    const audio: TuningSidebarAudioTarget = {
      getLiveSlots: () => [slot],
      getLiveSlot: () => slot,
      getSavedCalibrations: () => [],
      availableChannels: 2,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      selectCalibration: vi.fn(),
      deleteCalibration: vi.fn(),
      uploadCalibrationFile: vi.fn(),
      persistState: vi.fn(),
      subscribe: () => () => {},
    };

    const mixerWatch: MixerWatchTarget = {
      modalOpen: false,
      config: createDefaultMixerWatchSessionConfig(),
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 0,
      draftPresetName: '',
      openModal: vi.fn(),
      closeModal: vi.fn(),
      setDraftPresetName: vi.fn(),
      saveNewPreset: vi.fn(),
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch: vi.fn(),
      subscribe: () => () => {},
    };

    let shouldFailAdv = true;
    const advLoader = vi.fn(async () => {
      if (shouldFailAdv) throw new Error('advanced settings chunk 404');
      return import('./inspectors/calibration/wsm-advanced-settings.js');
    });
    mockLazyLoaders.set('wsm-advanced-settings', advLoader);

    const sidebar = new WsmTuningSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;
    await vi.advanceTimersByTimeAsync(2000);
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await sidebar.updateComplete;

    expect(advLoader).toHaveBeenCalledTimes(3);
    const advFallback = sidebar.shadowRoot!.querySelector(
      '[data-testid="advanced-settings-load-fallback"]',
    );
    expect(advFallback).not.toBeNull();
    expect(advFallback!.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    for (let i = 0; i < 15; i++) {
      sources.live.setFrames([createSkeletonLiveFrame(slot)]);
      await sidebar.updateComplete;
    }
    expect(advLoader).toHaveBeenCalledTimes(3);

    shouldFailAdv = false;
    (advFallback!.querySelector('[data-testid="lazy-retry-btn"]') as HTMLButtonElement).click();
    for (let i = 0; i < 6; i++) await Promise.resolve();
    await sidebar.updateComplete;

    expect(advLoader).toHaveBeenCalledTimes(4);
    expect(
      sidebar.shadowRoot!.querySelector('[data-testid="advanced-settings-load-fallback"]'),
    ).toBeNull();
    const liveInsp = sidebar.shadowRoot!.querySelector('wsm-live-inspector')!;
    await (liveInsp as { updateComplete: Promise<boolean> }).updateComplete;
    expect(liveInsp.shadowRoot!.querySelector('wsm-advanced-settings')).not.toBeNull();

    // Selecting static EQ skips 25 Hz 'live' re-renders completely
    (sidebar.shadowRoot!.querySelector('[data-testid="btn-add-eq"]') as HTMLButtonElement).click();
    await sidebar.updateComplete;
    const reqSpy = vi.spyOn(sidebar, 'requestUpdate');
    for (let i = 0; i < 25; i++) {
      sources.live.setFrames([createSkeletonLiveFrame(slot)]);
    }
    await sidebar.updateComplete;
    expect(reqSpy).not.toHaveBeenCalled();
  });
});
