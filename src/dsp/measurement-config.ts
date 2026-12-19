// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Measurement pipeline configuration types, defaults, and shared-vs-per-slot key helpers
 * (canonical definitions live in `src/domain/measurement/measurement-config.ts`).
 */

export {
  DEFAULT_MEASUREMENT_CONFIG,
  REFERENCE_CHANNEL_GLOBAL,
  SHARED_MEASUREMENT_CONFIG_KEYS,
  resolveEffectiveReferenceChannel,
  splitMeasurementConfigPartial,
  type AveragingType,
  type InputPreFilterType,
  type MeasurementPipelineConfig,
  type TransferEstimatorType,
} from '../domain/measurement/measurement-config.js';
