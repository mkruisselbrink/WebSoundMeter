// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Multi-slot Live Measurement configuration state and skeleton frame builder for `AudioEngine`.
 */

import { createId } from 'stagebus/utils';
import { createDefaultLiveSlot } from '../domain/sources/live-slot.js';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import {
  DEFAULT_MEASUREMENT_CONFIG,
  resolveEffectiveReferenceChannel,
  splitMeasurementConfigPartial,
} from '../dsp/analyzer-pipeline.js';
import type { LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';

/** Manages the ordered list of live measurement slots, global reference channel, and calibration labels. */
export class LiveSlotManager {
  private liveSlots: LiveMeasurementSlotConfig[] = [createDefaultLiveSlot()];
  private globalReferenceChannel = 1;
  private readonly calibrationNames = new Map<string, string>();

  getGlobalReferenceChannel(): number {
    return this.globalReferenceChannel;
  }

  setGlobalReferenceChannel(refChannel: number): void {
    this.globalReferenceChannel = refChannel;
  }

  getSlots(): readonly LiveMeasurementSlotConfig[] {
    return this.liveSlots;
  }

  getSlot(slotId: string = 'live-measurement'): LiveMeasurementSlotConfig {
    return (
      this.liveSlots.find((s) => s.id === slotId) ?? this.liveSlots[0] ?? createDefaultLiveSlot()
    );
  }

  setSlots(slots: readonly LiveMeasurementSlotConfig[]): void {
    this.liveSlots = slots.length > 0 ? [...slots] : [createDefaultLiveSlot()];
  }

  addSlot(partial?: Partial<LiveMeasurementSlotConfig>): LiveMeasurementSlotConfig {
    const idx = this.liveSlots.length;
    const base = createDefaultLiveSlot(createId('live'), idx);
    const primaryCfg = this.liveSlots[0]?.config ?? DEFAULT_MEASUREMENT_CONFIG;
    const { sharedPartial } = splitMeasurementConfigPartial(primaryCfg);
    const created: LiveMeasurementSlotConfig = {
      ...base,
      ...partial,
      config: {
        ...base.config,
        ...sharedPartial,
        ...(partial?.config ?? {}),
      },
    };
    this.liveSlots = [...this.liveSlots, created];
    return created;
  }

  removeSlot(slotId: string): boolean {
    if (this.liveSlots.length <= 1) return false;
    this.liveSlots = this.liveSlots.filter((s) => s.id !== slotId);
    this.calibrationNames.delete(slotId);
    return true;
  }

  updateSlot(slotId: string, partial: Partial<LiveMeasurementSlotConfig>): void {
    this.liveSlots = this.liveSlots.map((slot) => {
      if (slot.id !== slotId) return slot;
      return {
        ...slot,
        ...partial,
        config: partial.config ? { ...slot.config, ...partial.config } : slot.config,
      };
    });
  }

  applyMeasurementConfigPartial(
    partial: Partial<MeasurementPipelineConfig>,
    targetSlotId: string,
  ): void {
    const { sharedPartial, perSlotPartial } = splitMeasurementConfigPartial(partial);
    const hasShared = Object.keys(sharedPartial).length > 0;
    this.liveSlots = this.liveSlots.map((s) => {
      let nextCfg = s.config;
      if (hasShared) {
        nextCfg = { ...nextCfg, ...sharedPartial };
      }
      if (s.id === targetSlotId && Object.keys(perSlotPartial).length > 0) {
        nextCfg = { ...nextCfg, ...perSlotPartial };
      }
      return nextCfg !== s.config ? { ...s, config: nextCfg } : s;
    });
  }

  replaceSlotConfig(slotId: string, config: MeasurementPipelineConfig): void {
    this.liveSlots = this.liveSlots.map((s) => (s.id === slotId ? { ...s, config } : s));
  }

  setCalibrationLabel(slotId: string, label: string): void {
    this.calibrationNames.set(slotId, label);
  }

  clearCalibrationLabel(slotId: string): void {
    this.calibrationNames.delete(slotId);
  }

  getCalibrationLabel(slotId: string): string | null {
    return this.calibrationNames.get(slotId) ?? null;
  }

  collectActivePhysicalChannels(): number[] {
    const chs: number[] = [];
    for (const slot of this.liveSlots) {
      if (slot.measurementChannel >= 0) {
        chs.push(slot.measurementChannel);
      }
      const effectiveRef = resolveEffectiveReferenceChannel(
        slot.referenceChannel,
        this.globalReferenceChannel,
      );
      if (effectiveRef >= 0) {
        chs.push(effectiveRef);
      }
    }
    return chs;
  }
}
