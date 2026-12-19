// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types, defaults, and shared-vs-per-slot helpers for measurement pipeline configuration.
 */

import type { OctaveSmoothingType, WindowFunctionType } from 'stagebus/dsp';
import type { FeedbackReferenceMode, FeedbackSensitivityMode } from '../feedback/types.js';

/** Spectral averaging strategy (`'off'`, `'fifo'`, or exponential `'lpf'`). */
export type AveragingType = 'off' | 'fifo' | 'lpf';
/** Dual-channel transfer function estimator formula (`'h1'` cross-spectral or `'ratio'`). */
export type TransferEstimatorType = 'h1' | 'ratio';

/** Input pre-filter curve applied before measurement FFT and metering. */
export type InputPreFilterType = 'Z' | 'A' | 'C' | 'notch-1k';

/** Configuration parameters governing a single `MeasurementPipeline` instance. */
export interface MeasurementPipelineConfig {
  id: string;
  name: string;
  color: string;
  sampleRate: number;
  fftSize: number;
  windowType: WindowFunctionType;
  averagingType: AveragingType;
  fifoDepth: number;
  lpfCutoffHz: number;
  coherenceDepth: number;
  estimator: TransferEstimatorType;
  octaveSmoothing: OctaveSmoothingType;
  /** Delay applied to Reference channel in milliseconds to align with Measurement */
  delayMs: number;
  /** Input gain applied to Measurement channel in dB */
  gainDb: number;
  invertPolarity: boolean;
  inputFilter: InputPreFilterType;
  splOffsetDb: number;
  calibrationEnabled: boolean;
  /** Per-slot acoustic feedback detector sensitivity profile */
  feedbackMode?: FeedbackSensitivityMode;
  /** How Reference (R) interacts with single-slot Feedback Watch (default: 'closed-loop-mix') */
  feedbackRefMode?: FeedbackReferenceMode;
}

/** Default configuration applied to newly created measurement pipelines. */
export const DEFAULT_MEASUREMENT_CONFIG: MeasurementPipelineConfig = {
  id: 'live-measurement',
  name: 'Live Measurement',
  color: '#38bdf8',
  sampleRate: 48000,
  fftSize: 4096,
  windowType: 'hann',
  averagingType: 'fifo',
  fifoDepth: 16,
  lpfCutoffHz: 1.0,
  coherenceDepth: 16,
  estimator: 'h1',
  octaveSmoothing: 'off',
  delayMs: 0.0,
  gainDb: 0.0,
  invertPolarity: false,
  inputFilter: 'Z',
  splOffsetDb: 100.0,
  calibrationEnabled: false,
  feedbackMode: 'foh-normal',
  feedbackRefMode: 'closed-loop-mix',
};

/** Sentinel value on `LiveMeasurementSlotConfig.referenceChannel` meaning "follow the Topbar Global Reference Channel". */
export const REFERENCE_CHANNEL_GLOBAL = -2;

/** Resolves `slotRefChannel` to `globalRefChannel` when set to `REFERENCE_CHANNEL_GLOBAL`. */
export function resolveEffectiveReferenceChannel(
  slotRefChannel: number,
  globalRefChannel: number,
): number {
  return slotRefChannel === REFERENCE_CHANNEL_GLOBAL ? globalRefChannel : slotRefChannel;
}

/** Config keys synchronized globally across all active measurement slots. */
export const SHARED_MEASUREMENT_CONFIG_KEYS = [
  'sampleRate',
  'fftSize',
  'windowType',
  'averagingType',
  'fifoDepth',
  'lpfCutoffHz',
  'coherenceDepth',
  'estimator',
  'octaveSmoothing',
] as const;

/** Splits a partial pipeline config update into global-shared and per-slot subsets. */
export function splitMeasurementConfigPartial(partial: Partial<MeasurementPipelineConfig>): {
  sharedPartial: Partial<MeasurementPipelineConfig>;
  perSlotPartial: Partial<MeasurementPipelineConfig>;
} {
  const sharedPartial: Partial<MeasurementPipelineConfig> = {};
  const perSlotPartial: Partial<MeasurementPipelineConfig> = {};
  const sharedSet = new Set<string>(SHARED_MEASUREMENT_CONFIG_KEYS);
  for (const [k, v] of Object.entries(partial)) {
    if (v === undefined) continue;
    if (sharedSet.has(k)) {
      (sharedPartial as Record<string, unknown>)[k] = v;
    } else {
      (perSlotPartial as Record<string, unknown>)[k] = v;
    }
  }
  return { sharedPartial, perSlotPartial };
}
