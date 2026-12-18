// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { createDefaultLiveSlot } from '../../domain/sources/live-slot.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import type {
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import { WsmShowSidebar, type ShowSidebarAudioTarget } from './wsm-show-sidebar.js';

describe('WsmShowSidebar, WsmLiveMicsCard & WsmShowLimitsCard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts Live Mics, Ring Log, and Show Limits cards and coordinates Reset Log confirmation & CSV export', async () => {
    const slot = createDefaultLiveSlot();
    const updateSplThresholds = vi.fn();
    const resetShowLog = vi.fn();
    const exportSplCsv = vi.fn();
    const persistState = vi.fn();

    const workspace: WorkspaceLayoutTarget = {
      workspaceMode: 'show',
      layoutPreset: 'show-dual',
      audioInputMode: 'simulator',
      splWeighting: 'A',
      splTime: 'Fast',
      splAlertThresholds: { ...DEFAULT_SPL_ALERT_THRESHOLDS },
      tuningAdvancedOpen: false,
      setSplWeighting: vi.fn(),
      setSplTime: vi.fn(),
      updateSplThresholds,
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    };

    const audio: ShowSidebarAudioTarget = {
      getLiveSlots: () => [slot],
      getLiveSlot: () => slot,
      availableChannels: 4,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      wakeLockActive: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot: vi.fn(),
      toggleSourceVisibility: vi.fn(),
      updateLiveSlotMeta: vi.fn(),
      updateMeasurementConfig: vi.fn(),
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      resetShowLog,
      exportSplCsv,
      setSplHistoryWindow: vi.fn(),
      persistState,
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

    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });

    const sidebar = new WsmShowSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    const micsCard = sidebar.shadowRoot!.querySelector('wsm-live-mics-card')!;
    const limitsCard = sidebar.shadowRoot!.querySelector('wsm-show-limits-card')!;
    const ringCard = sidebar.shadowRoot!.querySelector('wsm-ring-log-card')!;
    expect(micsCard).not.toBeNull();
    expect(limitsCard).not.toBeNull();
    expect(ringCard).not.toBeNull();

    await (limitsCard as { updateComplete: Promise<boolean> }).updateComplete;
    const warnInp = limitsCard.shadowRoot!.querySelector(
      '[data-testid="input-spl-warn-db"]',
    ) as HTMLInputElement;
    warnInp.value = '95';
    warnInp.dispatchEvent(new Event('change', { bubbles: true }));
    expect(updateSplThresholds).toHaveBeenCalledWith({ warningDb: 95 });
    expect(persistState).toHaveBeenCalledWith('none');

    // Two-step Reset Log arming then confirm
    const resetBtn = limitsCard.shadowRoot!.querySelector(
      '[data-testid="btn-reset-show-log"]',
    ) as HTMLButtonElement;
    resetBtn.click();
    await sidebar.updateComplete;
    await (limitsCard as { updateComplete: Promise<boolean> }).updateComplete;
    expect(resetShowLog).not.toHaveBeenCalled();
    expect(resetBtn.textContent?.trim()).toBe('Confirm Reset?');

    resetBtn.click();
    expect(resetShowLog).toHaveBeenCalledTimes(1);

    (
      limitsCard.shadowRoot!.querySelector(
        '[data-testid="btn-export-spl-csv"]',
      ) as HTMLButtonElement
    ).click();
    expect(exportSplCsv).toHaveBeenCalledTimes(1);
  });
});
