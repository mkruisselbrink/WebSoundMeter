// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Slot management sub-API (`engine.slots`) coordinating `LiveSlotManager` state,
 * worker slot synchronization, calibration commands, and delay/averaging actions.
 */

import {
  type MixerWatchSessionConfig,
  collectEnabledMixerPhysicalChannels,
} from '../domain/mixer-watch/model.js';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type {
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from '../dsp/dsp-worker-protocol.js';
import type { SimulatorPresetId } from '../dsp/synthetic-rig.js';
import { LiveSlotManager } from './live-slot-manager.js';

/** Callbacks provided by `AudioEngine` to synchronize slot changes with worker and capture. */
export interface AudioEngineSlotsHost {
  readonly sendToWorker: (msg: WorkerInboundMessage) => void;
  readonly onSlotsChanged: () => void;
  readonly onSlotRemoved: (slotId: string) => void;
}

/** Composed live measurement slot API exposed as `engine.slots`. */
export class AudioEngineSlotsService {
  private readonly manager = new LiveSlotManager();

  constructor(private readonly host: AudioEngineSlotsHost) {}

  public getGlobalReferenceChannel(): number {
    return this.manager.getGlobalReferenceChannel();
  }

  public setGlobalReferenceChannel(refChannel: number): void {
    this.manager.setGlobalReferenceChannel(refChannel);
    this.host.onSlotsChanged();
  }

  public getLiveSlots(): readonly LiveMeasurementSlotConfig[] {
    return this.manager.getSlots();
  }

  public getLiveSlot(slotId: string = 'live-measurement'): LiveMeasurementSlotConfig {
    return this.manager.getSlot(slotId);
  }

  public setLiveSlots(slots: readonly LiveMeasurementSlotConfig[]): void {
    this.manager.setSlots(slots);
    this.host.onSlotsChanged();
  }

  public addLiveSlot(partial?: Partial<LiveMeasurementSlotConfig>): LiveMeasurementSlotConfig {
    const created = this.manager.addSlot(partial);
    this.host.onSlotsChanged();
    return created;
  }

  public removeLiveSlot(slotId: string): void {
    if (this.manager.removeSlot(slotId)) {
      this.host.onSlotRemoved(slotId);
      this.host.onSlotsChanged();
    }
  }

  public updateLiveSlot(slotId: string, partial: Partial<LiveMeasurementSlotConfig>): void {
    this.manager.updateSlot(slotId, partial);
    this.host.onSlotsChanged();
  }

  public getMeasurementConfig(slotId?: string): MeasurementPipelineConfig {
    return this.getLiveSlot(slotId).config;
  }

  public setSimulatorPreset(
    presetId: SimulatorPresetId,
    slotId: string = this.manager.getSlot().id,
  ): void {
    this.manager.updateSlot(slotId, { simulatorPreset: presetId });
    this.host.sendToWorker({ type: 'set-simulator-preset', slotId, preset: presetId });
  }

  public updateMeasurementConfig(
    partial: Partial<MeasurementPipelineConfig>,
    slotId: string = this.manager.getSlot().id,
  ): void {
    this.manager.applyMeasurementConfigPartial(partial, slotId);
    this.host.sendToWorker({
      type: 'update-measurement-config',
      slotId,
      config: partial,
    });
  }

  public loadCalibrationFile(
    text: string,
    name: string,
    slotId: string = this.manager.getSlot().id,
  ): void {
    this.host.sendToWorker({ type: 'load-calibration', slotId, text, name });
  }

  public clearCalibration(slotId: string = this.manager.getSlot().id): void {
    this.manager.clearCalibrationLabel(slotId);
    this.host.sendToWorker({ type: 'clear-calibration', slotId });
  }

  public findAndApplyDelay(slotId: string = this.manager.getSlot().id): void {
    this.host.sendToWorker({ type: 'apply-estimated-delay', slotId });
  }

  public resetAveraging(slotId?: string): void {
    this.host.sendToWorker({ type: 'reset-averaging', slotId });
  }

  public replaceSlotConfigFromWorker(slotId: string, config: MeasurementPipelineConfig): void {
    this.manager.replaceSlotConfig(slotId, config);
  }

  public setCalibrationLabelFromWorker(slotId: string, label: string): void {
    this.manager.setCalibrationLabel(slotId, label);
  }

  public collectActivePhysicalChannels(mixerWatchConfig: MixerWatchSessionConfig): number[] {
    const slotChs = this.manager.collectActivePhysicalChannels();
    if (!mixerWatchConfig.enabled || mixerWatchConfig.deviceMode !== 'follow-main') {
      return slotChs;
    }
    const mixerChs = collectEnabledMixerPhysicalChannels(
      mixerWatchConfig,
      this.manager.getGlobalReferenceChannel(),
    );
    return [...slotChs, ...mixerChs];
  }
}
