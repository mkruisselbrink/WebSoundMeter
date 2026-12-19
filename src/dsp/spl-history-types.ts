// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * SPL & Leq history data contracts, compliance alert thresholds, and energy-to-dB conversion
 * (canonical definitions live in `src/domain/spl/spl-history-types.ts`).
 */

export {
  DEFAULT_SPL_ALERT_THRESHOLDS,
  SPL_CHECKPOINT_MAX_AGE_MS,
  SPL_TIER_A_CAPACITY,
  SPL_TIER_B_CAPACITY,
  energyToDb,
  type SplAlertMetric,
  type SplAlertThresholds,
  type SplHistoryCheckpoint,
  type SplHistoryData,
  type SplHistoryTraceMode,
  type SplHistoryWindowSec,
} from '../domain/spl/spl-history-types.js';
