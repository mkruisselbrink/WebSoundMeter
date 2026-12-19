// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../../audio/audio-engine.js';
import { createDefaultLiveSlot } from '../../domain/sources/live-slot.js';
import { DEFAULT_GENERATOR_CONFIG } from '../../dsp/signal-generator.js';
import type {
  CalibrationTarget,
  GeneratorTarget,
  HardwareRoutingTarget,
  MixerWatchAudioTarget,
  SlotSessionTarget,
  SplSessionTarget,
} from '../../shared-ui/controller-contracts.js';
import { SourceStore } from '../../state/source-store.js';
import { AudioSessionController } from './audio-session-controller.js';
import { MixerWatchController } from './mixer-watch-controller.js';
import { WorkspaceLayoutController } from './workspace-layout-controller.js';

function makeControllerSetup() {
  const workspace = new WorkspaceLayoutController();
  const sources = new SourceStore({
    loadAll: async () => [],
    save: () => {},
    remove: () => {},
  });
  const mixerWatch = new MixerWatchController(() => {});
  const audio = new AudioSessionController(workspace, sources, mixerWatch);
  return { workspace, sources, mixerWatch, audio };
}

describe('AudioSessionController', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enforces Show-mode hardware generator lockout and resolves effective mixer device identity', () => {
    const { workspace, mixerWatch, audio } = makeControllerSetup();
    const updateGenMock = vi.fn();
    audio.engine = {
      capture: {
        updateGeneratorConfig: updateGenMock,
        getGeneratorConfig: () => ({ enabled: false, type: 'pink', levelDbFs: -12 }),
      },
      slots: {
        getLiveSlot: () => ({ simulatorPreset: 'pa-room-modes' }),
        getLiveSlots: () => [],
      },
    } as unknown as AudioEngine;

    workspace.workspaceMode = 'show';
    workspace.audioInputMode = 'hardware';
    audio.selectedDeviceId = 'hw-main';
    audio.selectedDeviceLabel = 'Focusrite 18i20';
    audio.genConfig = { ...DEFAULT_GENERATOR_CONFIG, enabled: true };

    audio.enforceShowHardwareGeneratorInterlock();
    expect(updateGenMock).toHaveBeenCalledWith({ enabled: false });

    expect(audio.getEffectiveMixerDeviceIdentity()).toEqual({
      deviceId: 'hw-main',
      deviceLabel: 'Focusrite 18i20',
    });

    mixerWatch.updateConfig({
      deviceMode: 'separate-device',
      separateDeviceId: 'usb-x32',
      separateDeviceLabel: 'Behringer X32',
    });
    expect(audio.getEffectiveMixerDeviceIdentity()).toEqual({
      deviceId: 'usb-x32',
      deviceLabel: 'Behringer X32',
    });
  });

  it('handles hardware open failures cleanly and auto-releases mic on warm pause timeout', async () => {
    vi.useFakeTimers();
    const { workspace, audio } = makeControllerSetup();
    const setInputMode = vi
      .fn()
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValue(undefined);
    const disconnectHardwareStreams = vi.fn();

    audio.engine = {
      capture: {
        setInputMode,
        getInputMode: () => 'simulator',
        setPaused: vi.fn(),
        updateGeneratorConfig: vi.fn(),
        getGeneratorConfig: () => ({ enabled: false, type: 'pink', levelDbFs: -12 }),
        listInputDevices: async () => [{ deviceId: 'dev-1', label: 'USB Pre' }],
        getAvailableChannels: () => 2,
        getAvailableOutputChannels: () => 2,
        isHardwareStreamHealthy: () => true,
        disconnectHardwareStreams,
      },
      slots: {
        getLiveSlot: () => ({ simulatorPreset: 'pa-room-modes' }),
        getLiveSlots: () => [],
      },
    } as unknown as AudioEngine;

    await audio.selectInputSource('hardware', 'dev-1');
    expect(audio.audioStatusError).toContain('Permission denied');
    expect(workspace.audioInputMode).toBe('simulator');

    await audio.selectInputSource('hardware', 'dev-1');
    expect(audio.audioStatusError).toBe('');
    expect(workspace.audioInputMode).toBe('hardware');

    audio.setAutoReleaseMinutes(2);
    await audio.togglePause();
    expect(audio.isPaused).toBe(true);
    expect(disconnectHardwareStreams).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2 * 60_000);
    expect(disconnectHardwareStreams).toHaveBeenCalledTimes(1);
    expect(audio.hardwareStreamDeferred).toBe(true);
    expect(audio.hardwareDisconnectReason).toBe('auto-idle');
  });

  it('implements all 6 role-scoped target contracts and delegates cleanly through cohesive sub-controllers', () => {
    const { workspace, sources, mixerWatch, audio } = makeControllerSetup();

    // Structural satisfaction of all 6 narrow target contracts
    const slotTarget: SlotSessionTarget = audio;
    const calTarget: CalibrationTarget = audio;
    const genTarget: GeneratorTarget = audio;
    const splTarget: SplSessionTarget = audio;
    const hwTarget: HardwareRoutingTarget = audio;
    const mwTarget: MixerWatchAudioTarget = audio;
    expect(slotTarget).toBe(audio);
    expect(calTarget).toBe(audio);
    expect(genTarget).toBe(audio);
    expect(splTarget).toBe(audio);
    expect(hwTarget).toBe(audio);
    expect(mwTarget).toBe(audio);

    const slot1 = createDefaultLiveSlot('live-measurement', 0);
    const slot2 = createDefaultLiveSlot('live-2', 1);
    const addLiveSlot = vi.fn(() => slot2);
    const removeLiveSlot = vi.fn();
    const updateLiveSlot = vi.fn();
    const updateMeasurementConfig = vi.fn();
    const findAndApplyDelay = vi.fn();
    const resetAveraging = vi.fn();
    const setGlobalReferenceChannel = vi.fn();
    const setGeneratorOutputChannel = vi.fn();
    const updateGeneratorConfig = vi.fn();
    const resetSplHistory = vi.fn();
    const exportSplCsv = vi.fn();
    const setSplHistoryWindow = vi.fn();

    audio.engine = {
      capture: {
        getInputMode: () => 'simulator',
        updateGeneratorConfig,
        getGeneratorConfig: () => ({ ...DEFAULT_GENERATOR_CONFIG, enabled: true }),
        setGeneratorOutputChannel,
        getAvailableChannels: () => 4,
        getAvailableOutputChannels: () => 2,
        getMixerWatchAvailableChannels: () => 16,
        getMixerWatchSampleRate: () => 48000,
        getMixerWatchStatusNotice: () => '',
        setMixerWatchConfig: vi.fn(async () => {}),
        getMixerWatchConfig: () => mixerWatch.config,
      },
      slots: {
        getLiveSlots: () => [slot1, slot2],
        getLiveSlot: (id?: string) => (id === slot2.id ? slot2 : slot1),
        addLiveSlot,
        removeLiveSlot,
        updateLiveSlot,
        updateMeasurementConfig,
        findAndApplyDelay,
        resetAveraging,
        setGlobalReferenceChannel,
        setSimulatorPreset: vi.fn(),
        applyCalibrationToSlot: vi.fn(),
      },
      worker: {
        resetSplHistory,
        exportSplCsv,
        setSplHistoryWindow,
      },
    } as unknown as AudioEngine;

    const listener = vi.fn();
    const unsub = audio.slots.subscribe(listener);

    // SlotSessionController actions
    audio.slots.addLiveSlot();
    expect(addLiveSlot).toHaveBeenCalledTimes(1);
    expect(sources.selection.selectedId).toBe(slot2.id);

    audio.slots.updateLiveSlotMeta(slot1.id, { name: 'Center Array' });
    expect(updateLiveSlot).toHaveBeenCalledWith(slot1.id, { name: 'Center Array' });

    audio.slots.toggleSourceVisibility(slot1.id, false);
    expect(updateLiveSlot).toHaveBeenCalledWith(slot1.id, { visible: false });

    audio.slots.findAndApplyDelay(slot2.id);
    expect(findAndApplyDelay).toHaveBeenCalledWith(slot2.id);

    // resetAveraging resets SPL history in tuning mode when includeSplInTuning=true, but not in show mode
    workspace.workspaceMode = 'tuning';
    audio.slots.resetAveraging(slot1.id, true);
    expect(resetAveraging).toHaveBeenCalledWith(slot1.id);
    expect(resetSplHistory).toHaveBeenCalledWith(slot1.id);

    resetSplHistory.mockClear();
    workspace.workspaceMode = 'show';
    audio.slots.resetAveraging(slot1.id, true);
    expect(resetSplHistory).not.toHaveBeenCalled();

    audio.slots.removeLiveSlot(slot2.id);
    expect(removeLiveSlot).toHaveBeenCalledWith(slot2.id);

    // GeneratorSessionController actions
    audio.generator.setGeneratorOutputChannel(1);
    expect(setGeneratorOutputChannel).toHaveBeenCalledWith(1);
    expect(audio.generatorOutputChannel).toBe(1);
    audio.generator.updateGenerator({ enabled: true, levelDbFs: -18 });
    expect(updateGeneratorConfig).toHaveBeenCalledWith({ enabled: true, levelDbFs: -18 });

    // SplSessionController actions
    audio.spl.setSplHistoryWindow(900);
    expect(setSplHistoryWindow).toHaveBeenCalledWith(900);
    audio.spl.exportSplCsv();
    expect(exportSplCsv).toHaveBeenCalledTimes(1);
    audio.spl.resetShowLog();
    expect(resetSplHistory).toHaveBeenCalledWith();

    // HardwareRoutingController actions
    audio.routing.setGlobalReferenceChannel(3);
    expect(setGlobalReferenceChannel).toHaveBeenCalledWith(3);
    expect(audio.globalReferenceChannel).toBe(3);

    // CalibrationSessionController & MixerWatchAudioController readbacks
    expect(audio.calibration.getSavedCalibrations()).toEqual([]);
    expect(audio.mixerAudio.mixerWatchAvailableChannels).toBe(16);
    expect(audio.mixerAudio.mixerWatchSampleRate).toBe(48000);

    expect(listener).toHaveBeenCalled();
    unsub();
  });
});
