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

function freezeSlotsSnapshot(
  slots: readonly LiveMeasurementSlotConfig[],
): readonly LiveMeasurementSlotConfig[] {
  return Object.freeze(
    slots.map((slot) =>
      Object.freeze({
        ...slot,
        config: Object.freeze({ ...slot.config }),
      }),
    ),
  );
}

/** Manages the ordered list of live measurement slots, global reference channel, and calibration labels. */
export class LiveSlotManager {
  private liveSlots: readonly LiveMeasurementSlotConfig[] = freezeSlotsSnapshot([
    createDefaultLiveSlot(),
  ]);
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
    this.liveSlots = freezeSlotsSnapshot(slots.length > 0 ? slots : [createDefaultLiveSlot()]);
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
    this.liveSlots = freezeSlotsSnapshot([...this.liveSlots, created]);
    return this.liveSlots[this.liveSlots.length - 1] ?? created;
  }

  removeSlot(slotId: string): boolean {
    if (this.liveSlots.length <= 1) return false;
    const next = this.liveSlots.filter((s) => s.id !== slotId);
    this.calibrationNames.delete(slotId);
    if (next.length !== this.liveSlots.length) {
      this.liveSlots = Object.freeze(next);
    }
    return true;
  }

  updateSlot(slotId: string, partial: Partial<LiveMeasurementSlotConfig>): void {
    let changed = false;
    const next = this.liveSlots.map((slot) => {
      if (slot.id !== slotId) return slot;
      changed = true;
      return {
        ...slot,
        ...partial,
        config: partial.config ? { ...slot.config, ...partial.config } : slot.config,
      };
    });
    if (changed) {
      this.liveSlots = freezeSlotsSnapshot(next);
    }
  }

  applyMeasurementConfigPartial(
    partial: Partial<MeasurementPipelineConfig>,
    targetSlotId: string,
  ): void {
    const { sharedPartial, perSlotPartial } = splitMeasurementConfigPartial(partial);
    const hasShared = Object.keys(sharedPartial).length > 0;
    let changed = false;
    const next = this.liveSlots.map((s) => {
      let nextCfg = s.config;
      if (hasShared) {
        nextCfg = { ...nextCfg, ...sharedPartial };
      }
      if (s.id === targetSlotId && Object.keys(perSlotPartial).length > 0) {
        nextCfg = { ...nextCfg, ...perSlotPartial };
      }
      if (nextCfg !== s.config) {
        changed = true;
        return { ...s, config: nextCfg };
      }
      return s;
    });
    if (changed) {
      this.liveSlots = freezeSlotsSnapshot(next);
    }
  }

  replaceSlotConfig(slotId: string, config: MeasurementPipelineConfig): void {
    let changed = false;
    const next = this.liveSlots.map((s) => {
      if (s.id !== slotId) return s;
      changed = true;
      return { ...s, config: { ...config } };
    });
    if (changed) {
      this.liveSlots = freezeSlotsSnapshot(next);
    }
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
