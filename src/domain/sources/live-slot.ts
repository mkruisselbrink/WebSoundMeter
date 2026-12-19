// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain factory helpers for default Live Measurement slot configurations and skeleton frames.
 */

import {
  DEFAULT_MEASUREMENT_CONFIG,
  type MeasurementPipelineConfig,
  REFERENCE_CHANNEL_GLOBAL,
} from '../measurement/measurement-config.js';
import type { SimulatorPresetId } from '../workspace/types.js';
import {
  DEFAULT_SOURCE_PALETTE,
  type SourceData,
  createEmptyFrequencyDomainData,
  createEmptyTimeDomainData,
} from './source-data.js';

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

/** Persisted microphone calibration curve record stored in IndexedDB. */
export interface StoredCalibrationFile {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly pointCount: number;
  readonly createdAt: string;
}

/** Category of change emitted by `SourceStore` to subscribers. */
export type SourceChangeKind = 'live' | 'authored' | 'selection';

/** Returns `true` when `id` identifies a live measurement slot source. */
export function isLiveSourceId(id: string): boolean {
  return id.startsWith('live-');
}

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
