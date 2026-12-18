// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain factory helpers for default Live Measurement slot configurations and skeleton frames.
 */

import {
  DEFAULT_MEASUREMENT_CONFIG,
  REFERENCE_CHANNEL_GLOBAL,
} from '../../dsp/analyzer-pipeline.js';
import type { LiveMeasurementSlotConfig } from '../../dsp/dsp-worker-protocol.js';
import type { SimulatorPresetId } from '../../dsp/synthetic-rig.js';
import {
  DEFAULT_SOURCE_PALETTE,
  type SourceData,
  createEmptyFrequencyDomainData,
  createEmptyTimeDomainData,
} from './source-data.js';

const SIMULATOR_PRESET_CYCLE: readonly SimulatorPresetId[] = [
  'pa-room-modes',
  'sub-top-misaligned',
  'comb-filtering',
  'flat-delayed',
  'noisy-crowd',
];

/** Creates a default live measurement slot configuration for the given index. */
export function createDefaultLiveSlot(
  id: string = 'live-measurement',
  index: number = 0,
): LiveMeasurementSlotConfig {
  const paletteIdx = index % DEFAULT_SOURCE_PALETTE.length;
  const preset = SIMULATOR_PRESET_CYCLE[index % SIMULATOR_PRESET_CYCLE.length];
  return {
    id,
    name: index === 0 ? 'Live Measurement' : `Live Measurement #${index + 1}`,
    color: DEFAULT_SOURCE_PALETTE[paletteIdx],
    visible: true,
    simulatorPreset: preset,
    measurementChannel: index === 0 ? 0 : index * 2,
    referenceChannel: REFERENCE_CHANNEL_GLOBAL,
    config: { ...DEFAULT_MEASUREMENT_CONFIG },
    activeCalibrationId: null,
  };
}

/** Builds an empty `SourceData` skeleton frame matching a live slot's FFT size and sample rate. */
export function createSkeletonLiveFrame(slot: LiveMeasurementSlotConfig): SourceData {
  const N = slot.config.fftSize || 4096;
  const binCount = (N >>> 1) + 1;
  const sr = slot.config.sampleRate || 48000;
  return {
    id: slot.id,
    name: slot.name,
    kind: 'measurement',
    color: slot.color,
    visible: slot.visible,
    active: true,
    sampleRate: sr,
    gainOffsetDb: 0,
    delayOffsetMs: 0,
    invertPolarity: slot.config.invertPolarity,
    createdAt: new Date().toISOString(),
    notes: '',
    freqData: createEmptyFrequencyDomainData(binCount, sr),
    timeData: createEmptyTimeDomainData(N, sr),
  };
}
