// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Worker lifecycle, frame-cache, SPL history, and event subscription sub-API (`engine.worker`).
 */

import { createSkeletonLiveFrame } from '../domain/sources/live-slot.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type {
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from '../dsp/dsp-worker-protocol.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from '../dsp/spl-history-types.js';
import {
  AudioEngineWorkerBridge,
  type LiveFramesCallback,
  type MixerWatchTelemetry,
  type SlotConfigUpdateCallback,
  type SplCheckpointsCallback,
  type SplCsvExportCallback,
} from './audio-engine-worker-bridge.js';

/** Host hooks consumed by `AudioEngineWorkerService`. */
export interface AudioEngineWorkerHost {
  readonly getSlots: () => readonly LiveMeasurementSlotConfig[];
  readonly getPrimarySlotId: () => string;
  readonly onMeasurementConfigUpdated: (slotId: string, config: MeasurementPipelineConfig) => void;
  readonly onCalibrationLoaded: (slotId: string, label: string) => void;
}

/** Composed DSP Worker telemetry, SPL history, and event subscription API (`engine.worker`). */
export class AudioEngineWorkerService {
  private readonly bridge: AudioEngineWorkerBridge;
  private readonly latestFramesById = new Map<string, SourceData>();
  private latestMixerTelemetry: MixerWatchTelemetry = {
    channelLevelsDbFs: {},
    mixerOnlyFeedbackTracks: [],
  };

  private readonly liveFramesListeners = new Set<LiveFramesCallback>();
  private readonly configListeners = new Set<SlotConfigUpdateCallback>();
  private readonly splCheckpointsListeners = new Set<SplCheckpointsCallback>();
  private readonly splCsvExportListeners = new Set<SplCsvExportCallback>();

  constructor(private readonly host: AudioEngineWorkerHost) {
    this.bridge = new AudioEngineWorkerBridge({
      getPrimarySlotId: () => this.host.getPrimarySlotId(),
      onFramesUpdated: (frames, mixerTelemetry) => {
        for (const f of frames) {
          const prev = this.latestFramesById.get(f.id);
          const merged: SourceData =
            f.splHistory === undefined && prev?.splHistory !== undefined
              ? { ...f, splHistory: prev.splHistory }
              : f;
          this.latestFramesById.set(f.id, merged);
        }
        if (mixerTelemetry) {
          this.latestMixerTelemetry = mixerTelemetry;
        }
        this.emitCurrentFrames();
      },
      onCheckpoints: (cps) => {
        for (const listener of this.splCheckpointsListeners) listener(cps);
      },
      onCsvExported: (csv) => {
        for (const listener of this.splCsvExportListeners) listener(csv);
      },
      onMeasurementConfigUpdated: (slotId, updatedConfig) => {
        this.host.onMeasurementConfigUpdated(slotId, updatedConfig);
        for (const listener of this.configListeners) listener(slotId, updatedConfig);
      },
      onCalibrationLoaded: (slotId, label) => {
        this.host.onCalibrationLoaded(slotId, label);
      },
    });
  }

  public send(msg: WorkerInboundMessage): void {
    this.bridge.send(msg);
  }

  public getLatestMixerTelemetry(): MixerWatchTelemetry {
    return this.latestMixerTelemetry;
  }

  public deleteCachedFrame(slotId: string): void {
    this.latestFramesById.delete(slotId);
  }

  public emitCurrentFrames(): void {
    const frames = this.host.getSlots().map((slot) => {
      const existing = this.latestFramesById.get(slot.id);
      if (existing) {
        return {
          ...existing,
          id: slot.id,
          name: slot.name,
          color: slot.color,
          visible: slot.visible,
        };
      }
      const skeleton = createSkeletonLiveFrame(slot);
      this.latestFramesById.set(slot.id, skeleton);
      return skeleton;
    });
    for (const listener of this.liveFramesListeners) {
      listener(frames, this.latestMixerTelemetry);
    }
  }

  public onLiveFrames(listener: LiveFramesCallback): () => void {
    this.liveFramesListeners.add(listener);
    this.emitCurrentFrames();
    return () => this.liveFramesListeners.delete(listener);
  }

  public onMeasurementConfigChange(listener: SlotConfigUpdateCallback): () => void {
    this.configListeners.add(listener);
    return () => this.configListeners.delete(listener);
  }

  public onSplHistoryCheckpoints(listener: SplCheckpointsCallback): () => void {
    this.splCheckpointsListeners.add(listener);
    return () => this.splCheckpointsListeners.delete(listener);
  }

  public onSplCsvExported(listener: SplCsvExportCallback): () => void {
    this.splCsvExportListeners.add(listener);
    return () => this.splCsvExportListeners.delete(listener);
  }

  public resetSplHistory(slotId?: string): void {
    if (slotId) {
      const existing = this.latestFramesById.get(slotId);
      if (existing) {
        this.latestFramesById.set(slotId, { ...existing, splHistory: undefined });
      }
    } else {
      for (const [id, existing] of this.latestFramesById.entries()) {
        this.latestFramesById.set(id, { ...existing, splHistory: undefined });
      }
    }
    this.bridge.send({ type: 'reset-spl-history', slotId });
  }

  public setSplHistoryWindow(windowSec: SplHistoryWindowSec): void {
    this.bridge.send({ type: 'set-spl-history-window', windowSec });
  }

  public hydrateSplHistory(checkpoints: readonly SplHistoryCheckpoint[]): void {
    if (checkpoints.length > 0) {
      this.bridge.send({ type: 'hydrate-spl-history', checkpoints });
    }
  }

  public exportSplCsv(): void {
    this.bridge.send({ type: 'export-spl-csv' });
  }

  public dispose(): void {
    this.bridge.dispose();
    this.liveFramesListeners.clear();
    this.configListeners.clear();
    this.splCheckpointsListeners.clear();
    this.splCsvExportListeners.clear();
  }
}
