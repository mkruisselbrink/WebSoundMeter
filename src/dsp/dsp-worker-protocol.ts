// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Typed message protocol and slot configuration shared between `AudioEngine` and `dsp.worker.ts`.
 */

import type { RingBufferStorage } from './ring-buffer.js';
import type { MixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { InputSourceMode } from '../domain/workspace/types.js';
import type { MeasurementPipelineConfig } from './analyzer-pipeline.js';
import type { DelayEstimate } from './deconvolution.js';
import type { DetectedFeedbackTrack } from './feedback-detector.js';
import type { SignalGeneratorConfig } from './signal-generator.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from './spl-history-types.js';
import type { SimulatorPresetId, SimulatorRigConfig } from './synthetic-rig.js';

export type { InputSourceMode };

/** Per-slot routing, simulator preset, and pipeline configuration synced to the DSP worker. */
export interface LiveMeasurementSlotConfig {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly visible: boolean;
  readonly simulatorPreset: SimulatorPresetId;
  readonly measurementChannel: number;
  /** -2 = Follow Global Ref, -1 = Internal Generator Loopback, >=0 = Physical In Ch */
  readonly referenceChannel: number;
  readonly config: MeasurementPipelineConfig;
  readonly activeCalibrationId: string | null;
}

/** Discriminated union of control and audio messages accepted by the DSP worker. */
export type WorkerInboundMessage =
  | {
      type: 'init';
      sampleRate: number;
      ringBufferStorage?: RingBufferStorage;
      mixerRingBufferStorage?: RingBufferStorage;
    }
  | { type: 'set-input-mode'; mode: InputSourceMode }
  | {
      type: 'sync-live-slots';
      slots: readonly LiveMeasurementSlotConfig[];
      channelTapMap: Record<number, number>;
      globalReferenceChannel?: number;
    }
  | {
      type: 'sync-mixer-watch';
      config: MixerWatchSessionConfig;
      channelTapMap: Record<number, number>;
      mixerSampleRate?: number;
      useSeparateRingBuffer?: boolean;
    }
  | {
      type: 'set-simulator-preset';
      slotId: string;
      preset: SimulatorPresetId | SimulatorRigConfig;
    }
  | {
      type: 'update-measurement-config';
      slotId: string;
      config: Partial<MeasurementPipelineConfig>;
    }
  | { type: 'update-generator-config'; config: Partial<SignalGeneratorConfig> }
  | { type: 'load-calibration'; slotId: string; text: string; name: string }
  | { type: 'clear-calibration'; slotId: string }
  | { type: 'find-delay'; slotId: string }
  | { type: 'apply-estimated-delay'; slotId: string }
  | { type: 'reset-averaging'; slotId?: string }
  | { type: 'reset-spl-history'; slotId?: string }
  | { type: 'set-spl-history-window'; windowSec: SplHistoryWindowSec }
  | { type: 'hydrate-spl-history'; checkpoints: readonly SplHistoryCheckpoint[] }
  | { type: 'export-spl-csv' }
  | { type: 'audio-chunk'; channels: Float32Array[] }
  | { type: 'mixer-audio-chunk'; channels: Float32Array[] }
  | { type: 'pause'; paused: boolean };

/** Mixer Watch live channel levels and mixer-only feedback tracks emitted by the DSP worker. */
export interface WorkerMixerTelemetryPayload {
  readonly channelLevelsDbFs: Readonly<Record<number, number>>;
  readonly mixerOnlyFeedbackTracks: readonly DetectedFeedbackTrack[];
}

/** Discriminated union of typed messages emitted by the DSP worker to the main thread. */
export type WorkerOutboundMessage =
  | {
      type: 'measurement-frames';
      frames: readonly SourceData[];
      mixerTelemetry?: WorkerMixerTelemetryPayload;
    }
  | { type: 'measurement-frame'; sourceData: SourceData }
  | { type: 'measurement-config-updated'; slotId: string; config: MeasurementPipelineConfig }
  | { type: 'simulator-config-updated'; slotId: string; config: SimulatorRigConfig }
  | { type: 'calibration-loaded'; slotId: string; name: string; pointCount: number }
  | { type: 'delay-found'; slotId: string; estimate: DelayEstimate }
  | { type: 'spl-history-checkpoints'; checkpoints: readonly SplHistoryCheckpoint[] }
  | { type: 'spl-csv-exported'; csv: string }
  | { type: 'worker-error'; error: string };

/** Strongly-typed outbound message emitter callback used by `DspWorkerRuntime`. */
export type WorkerPostMessageFn = (msg: WorkerOutboundMessage) => void;
