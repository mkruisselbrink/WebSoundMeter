// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Web Worker bridge managing DSP worker instantiation, typed inbound/outbound message
 * dispatch, and latest frame/telemetry listener registries for `AudioEngine`.
 */

import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type { WorkerInboundMessage, WorkerOutboundMessage } from '../dsp/dsp-worker-protocol.js';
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

    this.worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (!msg) return;

      switch (msg.type) {
        case 'measurement-frames':
          handlers.onFramesUpdated(msg.frames, msg.mixerTelemetry);
          break;
        case 'measurement-frame':
          handlers.onFramesUpdated([msg.sourceData]);
          break;
        case 'spl-history-checkpoints':
          handlers.onCheckpoints(msg.checkpoints);
          break;
        case 'spl-csv-exported':
          handlers.onCsvExported(msg.csv);
          break;
        case 'measurement-config-updated':
          handlers.onMeasurementConfigUpdated(
            msg.slotId || handlers.getPrimarySlotId(),
            msg.config,
          );
          break;
        case 'calibration-loaded':
          handlers.onCalibrationLoaded(msg.slotId, `${msg.name} (${msg.pointCount} pts)`);
          break;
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
