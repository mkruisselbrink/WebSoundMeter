// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Web Worker bridge managing DSP worker instantiation, typed inbound/outbound message
 * dispatch, and latest frame/telemetry listener registries for `AudioEngine`.
 */

import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type { WorkerInboundMessage } from '../dsp/dsp-worker-protocol.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import type { SplHistoryCheckpoint } from '../dsp/spl-history-types.js';
import type { SourceData } from '../domain/sources/source-data.js';

/** Latest per-channel mixer input levels and mixer-only feedback detections. */
export interface MixerWatchTelemetry {
  readonly channelLevelsDbFs: Readonly<Record<number, number>>;
  readonly mixerOnlyFeedbackTracks: readonly DetectedFeedbackTrack[];
}

/** Listener invoked with updated live measurement frames and optional mixer watch telemetry. */
export type LiveFramesCallback = (
  liveFrames: SourceData[],
  mixerTelemetry?: MixerWatchTelemetry,
) => void;
/** Listener invoked when a measurement slot's pipeline configuration changes. */
export type SlotConfigUpdateCallback = (slotId: string, config: MeasurementPipelineConfig) => void;
/** Listener invoked with updated SPL history checkpoint summaries. */
export type SplCheckpointsCallback = (checkpoints: readonly SplHistoryCheckpoint[]) => void;
/** Listener invoked with CSV-formatted SPL history export text. */
export type SplCsvExportCallback = (csv: string) => void;

/** Callbacks supplied by `AudioEngine` to handle parsed worker messages. */
export interface WorkerBridgeHandlers {
  readonly getPrimarySlotId: () => string;
  readonly onFramesUpdated: (
    frames: readonly SourceData[],
    mixerTelemetry?: MixerWatchTelemetry,
  ) => void;
  readonly onCheckpoints: (checkpoints: readonly SplHistoryCheckpoint[]) => void;
  readonly onCsvExported: (csv: string) => void;
  readonly onMeasurementConfigUpdated: (slotId: string, config: MeasurementPipelineConfig) => void;
  readonly onCalibrationLoaded: (slotId: string, label: string) => void;
}

/** Owns the dedicated DSP Web Worker and typed event routing. */
export class AudioEngineWorkerBridge {
  private readonly worker: Worker;

  constructor(handlers: WorkerBridgeHandlers) {
    this.worker = new Worker(new URL('../threads/dsp.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'measurement-frames' && Array.isArray(msg.frames)) {
        handlers.onFramesUpdated(
          msg.frames as SourceData[],
          msg.mixerTelemetry as MixerWatchTelemetry | undefined,
        );
      } else if (msg.type === 'measurement-frame' && msg.sourceData) {
        handlers.onFramesUpdated([msg.sourceData as SourceData]);
      } else if (msg.type === 'spl-history-checkpoints' && Array.isArray(msg.checkpoints)) {
        handlers.onCheckpoints(msg.checkpoints as SplHistoryCheckpoint[]);
      } else if (msg.type === 'spl-csv-exported' && typeof msg.csv === 'string') {
        handlers.onCsvExported(msg.csv);
      } else if (msg.type === 'measurement-config-updated' && msg.config) {
        const slotId = (msg.slotId as string) || handlers.getPrimarySlotId();
        handlers.onMeasurementConfigUpdated(slotId, msg.config as MeasurementPipelineConfig);
      } else if (msg.type === 'calibration-loaded' && msg.slotId) {
        handlers.onCalibrationLoaded(msg.slotId as string, `${msg.name} (${msg.pointCount} pts)`);
      }
    };
  }

  public send(msg: WorkerInboundMessage): void {
    this.worker.postMessage(msg);
  }

  public dispose(): void {
    this.worker.terminate();
  }
}
