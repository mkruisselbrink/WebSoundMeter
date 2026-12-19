// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../../domain/sources/live-slot.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history-types.js';
import {
  type MixerWatchTarget,
  type WorkspaceLayoutTarget,
  buildLiveSlotsSnapshotKey,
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

  it('reacts to authored/selection changes while paused and detects live slot mutations via buildLiveSlotsSnapshotKey', async () => {
    const slot = { ...createDefaultLiveSlot('live-measurement', 0), name: 'FOH Main' };
    const slot2 = { ...createDefaultLiveSlot('live-2', 1), name: 'Stage Wedge' };
    let slots = [slot, slot2];
    const audioListeners = new Set<() => void>();
    const notifyAudio = () => {
      for (const fn of audioListeners) fn();
    };

    const selectMock = vi.fn();
    const removeLiveSlot = vi.fn();
    const toggleSourceVisibility = vi.fn();
    const updateLiveSlotMeta = vi.fn((slotId: string, partial: Partial<typeof slot>) => {
      slots = slots.map((s) => (s.id === slotId ? { ...s, ...partial } : s));
      notifyAudio();
    });
    const updateMeasurementConfig = vi.fn();
    const onViewEqInTuning = vi.fn();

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
      updateSplThresholds: vi.fn(),
      setTuningAdvancedOpen: vi.fn(),
      subscribe: () => () => {},
    };

    const audio: ShowSidebarAudioTarget = {
      getLiveSlots: () => slots,
      getLiveSlot: (id?: string) => slots.find((s) => s.id === id) ?? slots[0],
      availableChannels: 4,
      globalReferenceChannel: 1,
      isHardwareDisconnected: false,
      wakeLockActive: false,
      addLiveSlot: vi.fn(),
      removeLiveSlot,
      toggleSourceVisibility,
      updateLiveSlotMeta,
      updateMeasurementConfig,
      findAndApplyDelay: vi.fn(),
      resetAveraging: vi.fn(),
      resetShowLog: vi.fn(),
      exportSplCsv: vi.fn(),
      setSplHistoryWindow: vi.fn(),
      persistState: vi.fn(),
      subscribe: (fn) => {
        audioListeners.add(fn);
        return () => audioListeners.delete(fn);
      },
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
    const frame1 = {
      ...createSkeletonLiveFrame(slot),
      feedbackTracks: [
        {
          id: 'fb-2k5',
          slotId: slot.id,
          slotName: slot.name,
          slotColor: slot.color,
          state: 'feedback' as const,
          frequencyHz: 2500,
          isoBandHz: 2500,
          isoBandLabel: '2.5 kHz',
          musicalNote: 'D#7',
          prominenceDb: 16,
          peakLevelDb: -4,
          estimatedQ: 24,
          durationMs: 350,
          firstDetectedAt: '12:00:00',
          latchRemainingRatio: 1,
        },
      ],
    };
    sources.live.setFrames([frame1, createSkeletonLiveFrame(slot2)]);

    const sidebar = new WsmShowSidebar();
    sidebar.audio = audio;
    sidebar.workspace = workspace;
    sidebar.sources = sources;
    sidebar.mixerWatch = mixerWatch;
    sidebar.onViewEqInTuning = onViewEqInTuning;
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;

    const reqSpy = vi.spyOn(sidebar, 'requestUpdate');

    // 1. Authored change while audio is paused (no 'live' ticks) must trigger sidebar re-render
    sources.authored.addEq();
    await sidebar.updateComplete;
    expect(reqSpy).toHaveBeenCalled();

    // 2. Selection change updates selected row in WsmLiveMicsCard
    reqSpy.mockClear();
    sources.selection.select('live-2');
    await sidebar.updateComplete;
    expect(reqSpy).toHaveBeenCalled();
    const micsCard = sidebar.shadowRoot!.querySelector('wsm-live-mics-card')!;
    await (micsCard as { updateComplete: Promise<boolean> }).updateComplete;
    expect(
      micsCard
        .shadowRoot!.querySelector('[data-testid="show-mic-live-2"]')
        ?.classList.contains('selected'),
    ).toBe(true);

    // 3. Slot metadata mutation changes buildLiveSlotsSnapshotKey & triggers audioSub re-render
    const keyBefore = buildLiveSlotsSnapshotKey(slots);
    reqSpy.mockClear();
    micsCard.dispatchEvent(
      new CustomEvent('update-slot-meta', {
        detail: { slotId: 'live-measurement', partial: { name: 'FOH Center' } },
        bubbles: true,
        composed: true,
      }),
    );
    await sidebar.updateComplete;
    await (micsCard as { updateComplete: Promise<boolean> }).updateComplete;
    expect(buildLiveSlotsSnapshotKey(slots)).not.toBe(keyBefore);
    expect(reqSpy).toHaveBeenCalled();
    expect(micsCard.shadowRoot!.textContent).toContain('FOH Center');

    // 4. Ring log Notch EQ + View EQ in Tuning delegation
    const ringCard = sidebar.shadowRoot!.querySelector('wsm-ring-log-card')!;
    await (ringCard as { updateComplete: Promise<boolean> }).updateComplete;
    const notchBtn = ringCard.shadowRoot!.querySelector('.btn-notch-eq') as HTMLButtonElement;
    notchBtn.click();
    await sidebar.updateComplete;
    await (ringCard as { updateComplete: Promise<boolean> }).updateComplete;

    const viewEqBtn = Array.from(
      ringCard.shadowRoot!.querySelectorAll('[data-testid="notch-confirm-banner"] button'),
    ).find((b) => b.textContent?.includes('Tuning')) as HTMLButtonElement | undefined;
    expect(viewEqBtn).toBeDefined();
    viewEqBtn!.click();
    expect(onViewEqInTuning).toHaveBeenCalledTimes(1);

    // Unused mock check
    expect(selectMock).not.toHaveBeenCalled();
    micsCard.dispatchEvent(
      new CustomEvent('delete-slot', {
        detail: { slotId: 'live-2' },
        bubbles: true,
        composed: true,
      }),
    );
    micsCard.dispatchEvent(
      new CustomEvent('toggle-slot-visibility', {
        detail: { slotId: 'live-measurement', visible: false },
        bubbles: true,
        composed: true,
      }),
    );
    expect(removeLiveSlot).toHaveBeenCalledWith('live-2');
    expect(toggleSourceVisibility).toHaveBeenCalledWith('live-measurement', false);
  });
});
