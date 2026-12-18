// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { createDefaultMixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import { createDefaultLiveSlot } from '../domain/sources/live-slot.js';
import type { MeasurementPipelineConfig } from './analyzer-pipeline.js';
import {
  dispatchWorkerInboundMessage,
  type DspWorkerCommandTarget,
} from './dsp-worker-message-router.js';
import { createRingBufferStorage } from './ring-buffer.js';
import type { SplHistoryCheckpoint } from './spl-history-types.js';

function createMockTarget(): DspWorkerCommandTarget {
  return {
    init: vi.fn(),
    setInputMode: vi.fn(),
    syncLiveSlots: vi.fn(),
    syncMixerWatch: vi.fn(),
    setSimulatorPreset: vi.fn(),
    updateMeasurementConfig: vi.fn(),
    updateGeneratorConfig: vi.fn(),
    loadCalibration: vi.fn(),
    clearCalibration: vi.fn(),
    findDelay: vi.fn(),
    applyEstimatedDelay: vi.fn(),
    resetAveraging: vi.fn(),
    resetSplHistory: vi.fn(),
    setSplHistoryWindow: vi.fn(),
    hydrateSplHistory: vi.fn(),
    exportSplCsv: vi.fn(),
    ingestAudioChunk: vi.fn(),
    ingestMixerAudioChunk: vi.fn(),
    setPaused: vi.fn(),
  };
}

describe('dispatchWorkerInboundMessage', () => {
  it('routes every WorkerInboundMessage variant cleanly to the matching DspWorkerCommandTarget method', () => {
    const target = createMockTarget();
    const slot = createDefaultLiveSlot();
    const storage = createRingBufferStorage(1024, false, 2);
    const mixerStorage = createRingBufferStorage(1024, false, 4);
    const mixerConfig = createDefaultMixerWatchSessionConfig();
    const measPatch: Partial<MeasurementPipelineConfig> = { delayMs: 8 };
    const checkpoints: SplHistoryCheckpoint[] = [
      {
        id: 'slot-1',
        savedAtMs: 1_700_000_000_000,
        sampleRate: 48000,
        splOffsetDb: 100,
        tierBCount: 1,
        tierBHead: 1,
        energyA: [0.01],
        energyC: [0.02],
        energyZ: [0.03],
        shortTermDbA: [82.4],
        shortTermDbC: [86.1],
        peakDb: [96.3],
      },
    ];
    const audioCh = [new Float32Array([0.1, -0.1])];
    const mixerCh = [new Float32Array([0.2, -0.2])];

    dispatchWorkerInboundMessage(target, {
      type: 'init',
      sampleRate: 48000,
      ringBufferStorage: storage,
      mixerRingBufferStorage: mixerStorage,
    });
    expect(target.init).toHaveBeenCalledWith({
      sampleRate: 48000,
      ringBufferStorage: storage,
      mixerRingBufferStorage: mixerStorage,
    });

    dispatchWorkerInboundMessage(target, { type: 'set-input-mode', mode: 'hardware' });
    expect(target.setInputMode).toHaveBeenCalledWith('hardware');

    dispatchWorkerInboundMessage(target, {
      type: 'sync-live-slots',
      slots: [slot],
      channelTapMap: { 0: 0, 1: 1 },
      globalReferenceChannel: -1,
    });
    expect(target.syncLiveSlots).toHaveBeenCalledWith({
      slots: [slot],
      channelTapMap: { 0: 0, 1: 1 },
      globalReferenceChannel: -1,
    });

    dispatchWorkerInboundMessage(target, {
      type: 'sync-mixer-watch',
      config: mixerConfig,
      channelTapMap: { 0: 0 },
      mixerSampleRate: 96000,
      useSeparateRingBuffer: true,
    });
    expect(target.syncMixerWatch).toHaveBeenCalledWith({
      config: mixerConfig,
      channelTapMap: { 0: 0 },
      mixerSampleRate: 96000,
      useSeparateRingBuffer: true,
    });

    dispatchWorkerInboundMessage(target, {
      type: 'set-simulator-preset',
      slotId: slot.id,
      preset: 'feedback-ring-demo',
    });
    expect(target.setSimulatorPreset).toHaveBeenCalledWith(slot.id, 'feedback-ring-demo');

    dispatchWorkerInboundMessage(target, {
      type: 'update-measurement-config',
      slotId: slot.id,
      config: measPatch,
    });
    expect(target.updateMeasurementConfig).toHaveBeenCalledWith(slot.id, measPatch);

    dispatchWorkerInboundMessage(target, {
      type: 'update-generator-config',
      config: { enabled: true, levelDbFs: -12 },
    });
    expect(target.updateGeneratorConfig).toHaveBeenCalledWith({ enabled: true, levelDbFs: -12 });

    dispatchWorkerInboundMessage(target, {
      type: 'load-calibration',
      slotId: slot.id,
      text: '100 0.5\n1000 -0.2',
      name: 'ECM8000.cal',
    });
    expect(target.loadCalibration).toHaveBeenCalledWith(
      slot.id,
      '100 0.5\n1000 -0.2',
      'ECM8000.cal',
    );

    dispatchWorkerInboundMessage(target, { type: 'clear-calibration', slotId: slot.id });
    expect(target.clearCalibration).toHaveBeenCalledWith(slot.id);

    dispatchWorkerInboundMessage(target, { type: 'find-delay', slotId: slot.id });
    expect(target.findDelay).toHaveBeenCalledWith(slot.id);

    dispatchWorkerInboundMessage(target, { type: 'apply-estimated-delay', slotId: slot.id });
    expect(target.applyEstimatedDelay).toHaveBeenCalledWith(slot.id);

    dispatchWorkerInboundMessage(target, { type: 'reset-averaging', slotId: slot.id });
    expect(target.resetAveraging).toHaveBeenCalledWith(slot.id);

    dispatchWorkerInboundMessage(target, { type: 'reset-spl-history', slotId: slot.id });
    expect(target.resetSplHistory).toHaveBeenCalledWith(slot.id);

    dispatchWorkerInboundMessage(target, { type: 'set-spl-history-window', windowSec: 900 });
    expect(target.setSplHistoryWindow).toHaveBeenCalledWith(900);

    dispatchWorkerInboundMessage(target, { type: 'hydrate-spl-history', checkpoints });
    expect(target.hydrateSplHistory).toHaveBeenCalledWith(checkpoints);

    dispatchWorkerInboundMessage(target, { type: 'export-spl-csv' });
    expect(target.exportSplCsv).toHaveBeenCalledTimes(1);

    dispatchWorkerInboundMessage(target, { type: 'audio-chunk', channels: audioCh });
    expect(target.ingestAudioChunk).toHaveBeenCalledWith(audioCh);

    dispatchWorkerInboundMessage(target, { type: 'mixer-audio-chunk', channels: mixerCh });
    expect(target.ingestMixerAudioChunk).toHaveBeenCalledWith(mixerCh);

    dispatchWorkerInboundMessage(target, { type: 'pause', paused: true });
    expect(target.setPaused).toHaveBeenCalledWith(true);
  });
});
