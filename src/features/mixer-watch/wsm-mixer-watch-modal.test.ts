// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  MixerWatchAudioTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import { WsmMixerWatchModal } from './wsm-mixer-watch-modal.js';

describe('WsmMixerWatchModal, WsmPatchPresets & WsmMixerChannelGrid', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.focus();
  });

  it('renders LED states, batch selects channels, and submits named patch presets', async () => {
    const config = {
      ...createDefaultMixerWatchSessionConfig(),
      enabled: true,
    };
    const updatePatch = vi.fn();
    const saveNewPreset = vi.fn();
    const setDraftPresetName = vi.fn();
    const closeModal = vi.fn();

    const mixerWatch: MixerWatchTarget = {
      modalOpen: true,
      config,
      library: { version: 1, profiles: [], deviceAffinity: {} },
      enabledChannelCount: 4,
      draftPresetName: 'Festival Stage',
      openModal: vi.fn(),
      closeModal,
      setDraftPresetName,
      saveNewPreset,
      updateActivePreset: vi.fn(),
      deleteActivePreset: vi.fn(),
      selectPreset: vi.fn(),
      selectMixerDevice: vi.fn(),
      updateConfig: vi.fn(),
      updatePatch,
      subscribe: () => () => {},
    };

    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'show',
      layoutPreset: 'show-dual',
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

    const audio: MixerWatchAudioTarget = {
      mixerWatchAvailableChannels: 16,
      mixerWatchSampleRate: 48000,
      mixerWatchStatusNotice: '',
      audioDevices: [],
      selectedDeviceId: '',
      selectedDeviceLabel: '',
      globalReferenceChannel: 1,
      mixerChannelLevelsDbFs: { 0: -6, 1: -24 }, // Ch 1 Hot, Ch 2 Signal
      getEffectiveMixerDeviceIdentity: () => ({ deviceId: '', deviceLabel: '' }),
      subscribe: () => () => {},
    };

    const modalEl = new WsmMixerWatchModal();
    modalEl.audio = audio;
    modalEl.workspace = workspace;
    modalEl.sources = new SourceStore({
      loadAll: async () => [],
      save: () => {},
      remove: () => {},
    });
    modalEl.mixerWatch = mixerWatch;

    document.body.appendChild(modalEl);
    await modalEl.updateComplete;

    const grid = modalEl.shadowRoot!.querySelector('wsm-mixer-channel-grid')!;
    await (grid as { updateComplete: Promise<boolean> }).updateComplete;

    const leds = grid.shadowRoot!.querySelectorAll('.mixer-ch-led');
    // 3 legend LEDs + 16 channel row LEDs
    expect(leds.length).toBeGreaterThanOrEqual(19);
    expect(leds[3].classList.contains('hot')).toBe(true);
    expect(leds[4].classList.contains('sig')).toBe(true);

    // Click Clear batch button -> triggers updatePatch with all disabled
    const clearBtn = Array.from(grid.shadowRoot!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Clear',
    )!;
    clearBtn.click();
    expect(updatePatch).toHaveBeenCalledTimes(1);

    const presets = modalEl.shadowRoot!.querySelector('wsm-patch-presets')!;
    await (presets as { updateComplete: Promise<boolean> }).updateComplete;
    const form = presets.shadowRoot!.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(saveNewPreset).toHaveBeenCalledWith('Festival Stage', {
      deviceId: '',
      deviceLabel: '',
    });

    (
      modalEl.shadowRoot!.querySelector('[data-testid="btn-mixer-watch-done"]') as HTMLButtonElement
    ).click();
    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  it('tracks A -> B -> A workspace changes across closed/open modal cycles without stale snapshot skips and ignores 25 Hz ticks while closed', async () => {
    let modalOpen = true;
    let audioInputMode: 'simulator' | 'hardware' = 'simulator';
    const mixerListeners = new Set<() => void>();
    const workspaceListeners = new Set<() => void>();

    const mixerWatch: MixerWatchTarget = {
      get modalOpen() {
        return modalOpen;
      },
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
      subscribe: (fn) => {
        mixerListeners.add(fn);
        return () => mixerListeners.delete(fn);
      },
    };

    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'show',
      layoutPreset: 'show-dual',
      get audioInputMode() {
        return audioInputMode;
      },
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: DEFAULT_SPL_ALERT_THRESHOLDS,
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: (fn) => {
        workspaceListeners.add(fn);
        return () => workspaceListeners.delete(fn);
      },
    };

    const audio: MixerWatchAudioTarget = {
      mixerWatchAvailableChannels: 16,
      mixerWatchSampleRate: 48000,
      mixerWatchStatusNotice: '',
      audioDevices: [],
      selectedDeviceId: '',
      selectedDeviceLabel: '',
      globalReferenceChannel: 1,
      mixerChannelLevelsDbFs: {},
      getEffectiveMixerDeviceIdentity: () => ({ deviceId: '', deviceLabel: '' }),
      subscribe: () => () => {},
    };

    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    const modalEl = new WsmMixerWatchModal();
    modalEl.audio = audio;
    modalEl.workspace = workspace;
    modalEl.sources = sources;
    modalEl.mixerWatch = mixerWatch;
    document.body.appendChild(modalEl);
    await modalEl.updateComplete;
    const sbusModal = modalEl.shadowRoot!.querySelector('sbus-modal') as unknown as {
      updateComplete: Promise<boolean>;
    };
    await sbusModal.updateComplete;

    const devSelect = modalEl.shadowRoot!.querySelector(
      '[data-testid="select-mixer-watch-device"]',
    ) as HTMLSelectElement;
    expect(devSelect.disabled).toBe(true); // A: simulator

    // Close modal, flip A -> B ('hardware') while closed, confirm subsequent closed & 25 Hz ticks are no-ops
    modalOpen = false;
    mixerListeners.forEach((fn) => fn());
    await modalEl.updateComplete;
    await sbusModal.updateComplete;
    // Blur slotted focus so happy-dom ShadowRoot.activeElement doesn't walk into document.host
    (modalEl.shadowRoot?.activeElement as HTMLElement | null)?.blur?.();
    document.body.focus();

    audioInputMode = 'hardware';
    workspaceListeners.forEach((fn) => fn());
    await modalEl.updateComplete;

    const reqSpy = vi.spyOn(modalEl, 'requestUpdate');
    workspaceListeners.forEach((fn) => fn());
    for (let i = 0; i < 25; i++) {
      sources.live.setFrames([]);
    }
    await modalEl.updateComplete;
    expect(reqSpy).not.toHaveBeenCalled();

    // Re-open modal (renders B = hardware), then flip B -> A ('simulator') while open
    modalOpen = true;
    mixerListeners.forEach((fn) => fn());
    await modalEl.updateComplete;
    await sbusModal.updateComplete;
    expect(devSelect.disabled).toBe(false);

    audioInputMode = 'simulator';
    workspaceListeners.forEach((fn) => fn());
    await modalEl.updateComplete;
    await sbusModal.updateComplete;
    await Promise.resolve();
    expect(devSelect.disabled).toBe(true);
  });
});
