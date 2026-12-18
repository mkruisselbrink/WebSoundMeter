// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  AudioSessionTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import { WsmMixerWatchModal } from './wsm-mixer-watch-modal.js';

describe('WsmMixerWatchModal, WsmPatchPresets & WsmMixerChannelGrid', () => {
  afterEach(() => {
    document.body.innerHTML = '';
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

    const audio = {
      engine: {
        getMixerWatchAvailableChannels: () => 16,
        getMixerWatchSampleRate: () => 48000,
        getMixerWatchStatusNotice: () => '',
      } as unknown as AudioEngine,
      audioDevices: [],
      selectedDeviceId: '',
      selectedDeviceLabel: '',
      globalReferenceChannel: 1,
      mixerChannelLevelsDbFs: { 0: -6, 1: -24 }, // Ch 1 Hot, Ch 2 Signal
      getEffectiveMixerDeviceIdentity: () => ({ deviceId: '', deviceLabel: '' }),
      subscribe: () => () => {},
    } as unknown as AudioSessionTarget;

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
});
