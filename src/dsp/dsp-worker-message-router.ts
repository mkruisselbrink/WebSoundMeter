// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed inbound worker message router mapping `WorkerInboundMessage` variants
 * onto `DspWorkerCommandTarget` methods without exposing mutable runtime state.
 */

import type { MixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import type { MeasurementPipeline, MeasurementPipelineConfig } from './analyzer-pipeline.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
  WorkerPostMessageFn,
} from './dsp-worker-protocol.js';
import type { RingBufferStorage } from './ring-buffer.js';
import type { SignalGeneratorConfig } from './signal-generator.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from './spl-history-types.js';
import type {
  SimulatorPresetId,
  SimulatorRigConfig,
  SyntheticAcousticRig,
} from './synthetic-rig.js';

export type { WorkerPostMessageFn };

/** Runtime slot state owned by `DspWorkerRuntime`. */
export interface LiveSlotRuntime {
  slot: LiveMeasurementSlotConfig;
  pipeline: MeasurementPipeline;
  simulatorRig: SyntheticAcousticRig;
}

/** Narrow command contract implemented by `DspWorkerRuntime` for inbound worker messages. */
export interface DspWorkerCommandTarget {
  init(params: {
    readonly sampleRate: number;
    readonly ringBufferStorage?: RingBufferStorage;
    readonly mixerRingBufferStorage?: RingBufferStorage;
  }): void;
  setInputMode(mode: InputSourceMode): void;
  syncLiveSlots(params: {
    readonly slots: readonly LiveMeasurementSlotConfig[];
    readonly channelTapMap: Record<number, number>;
    readonly globalReferenceChannel?: number;
  }): void;
  syncMixerWatch(params: {
    readonly config: MixerWatchSessionConfig;
    readonly channelTapMap: Record<number, number>;
    readonly mixerSampleRate?: number;
    readonly useSeparateRingBuffer?: boolean;
  }): void;
  setSimulatorPreset(slotId: string, preset: SimulatorPresetId | SimulatorRigConfig): void;
  updateMeasurementConfig(slotId: string, config: Partial<MeasurementPipelineConfig>): void;
  updateGeneratorConfig(config: Partial<SignalGeneratorConfig>): void;
  loadCalibration(slotId: string, text: string, name: string): void;
  clearCalibration(slotId: string): void;
  findDelay(slotId: string): void;
  applyEstimatedDelay(slotId: string): void;
  resetAveraging(slotId?: string): void;
  resetSplHistory(slotId?: string): void;
  setSplHistoryWindow(windowSec: SplHistoryWindowSec): void;
  hydrateSplHistory(checkpoints: readonly SplHistoryCheckpoint[]): void;
  exportSplCsv(): void;
  ingestAudioChunk(channels: readonly Float32Array[]): void;
  ingestMixerAudioChunk(channels: readonly Float32Array[]): void;
  setPaused(paused: boolean): void;
}

/** Routes a single `WorkerInboundMessage` to the matching typed `DspWorkerCommandTarget` handler. */
export function dispatchWorkerInboundMessage(
  target: DspWorkerCommandTarget,
  msg: WorkerInboundMessage,
): void {
  switch (msg.type) {
    case 'init':
      target.init({
        sampleRate: msg.sampleRate,
        ringBufferStorage: msg.ringBufferStorage,
        mixerRingBufferStorage: msg.mixerRingBufferStorage,
      });
      break;

    case 'set-input-mode':
      target.setInputMode(msg.mode);
      break;

    case 'sync-live-slots':
      target.syncLiveSlots({
        slots: msg.slots,
        channelTapMap: msg.channelTapMap,
        globalReferenceChannel: msg.globalReferenceChannel,
      });
      break;

    case 'sync-mixer-watch':
      target.syncMixerWatch({
        config: msg.config,
        channelTapMap: msg.channelTapMap,
        mixerSampleRate: msg.mixerSampleRate,
        useSeparateRingBuffer: msg.useSeparateRingBuffer,
      });
      break;

    case 'set-simulator-preset':
      target.setSimulatorPreset(msg.slotId, msg.preset);
      break;

    case 'update-measurement-config':
      target.updateMeasurementConfig(msg.slotId, msg.config);
      break;

    case 'update-generator-config':
      target.updateGeneratorConfig(msg.config);
      break;

    case 'load-calibration':
      target.loadCalibration(msg.slotId, msg.text, msg.name);
      break;

    case 'clear-calibration':
      target.clearCalibration(msg.slotId);
      break;

    case 'find-delay':
      target.findDelay(msg.slotId);
      break;

    case 'apply-estimated-delay':
      target.applyEstimatedDelay(msg.slotId);
      break;

    case 'reset-averaging':
      target.resetAveraging(msg.slotId);
      break;

    case 'reset-spl-history':
      target.resetSplHistory(msg.slotId);
      break;

    case 'set-spl-history-window':
      target.setSplHistoryWindow(msg.windowSec);
      break;

    case 'hydrate-spl-history':
      target.hydrateSplHistory(msg.checkpoints);
      break;

    case 'export-spl-csv':
      target.exportSplCsv();
      break;

    case 'audio-chunk':
      target.ingestAudioChunk(msg.channels);
      break;

    case 'mixer-audio-chunk':
      target.ingestMixerAudioChunk(msg.channels);
      break;

    case 'pause':
      target.setPaused(msg.paused);
      break;

    default: {
      const exhaustive: never = msg;
      throw new Error(`Unhandled worker inbound message: ${JSON.stringify(exhaustive)}`);
    }
  }
}
