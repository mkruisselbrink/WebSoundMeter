// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../../audio/live-slot-manager.js';
import { createDefaultMixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../../dsp/spl-history.js';
import type {
  AudioSessionTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import './inspectors/eq/wsm-eq-inspector.js';
import { WsmTuningSidebar } from './wsm-tuning-sidebar.js';

describe('WsmTuningSidebar & Inspector Elements', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches between Live, Stored, EQ (sbus-dsp-chain-editor), and Union inspectors via entity tree', async () => {
    const slot = createDefaultLiveSlot();
    const sources = new SourceStore({ loadAll: async () => [], save: () => {}, remove: () => {} });
    sources.setLiveFrames([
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

    const audio = {
      engine: {
        getLiveSlots: () => [slot],
        getLiveSlot: () => slot,
      } as unknown as AudioEngine,
      calibrationMgr: { getAll: () => [] },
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
    } as unknown as AudioSessionTarget;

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
});
