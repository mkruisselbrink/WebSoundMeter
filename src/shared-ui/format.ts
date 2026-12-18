// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared UI formatting helpers for frequencies, SPL readouts, and signed dB values.
 */

import { isSilenceFloorDb } from '../domain/spl/spl-compliance.js';

/** Formats a frequency in Hz or kHz (`2480` -> `"2.48 kHz"`, `420` -> `"420 Hz"`). */
export function formatFrequencyHzOrKhz(freqHz: number): string {
  return freqHz >= 1000 ? `${(freqHz / 1000).toFixed(2)} kHz` : `${Math.round(freqHz)} Hz`;
}

/** Formats an SPL/Leq dB reading or returns `—` when disconnected or at the silence floor. */
export function formatSplReadout(db: number, disconnected = false): string {
  return disconnected || isSilenceFloorDb(db) ? '—' : db.toFixed(1);
}

/** Formats a signed dB delta with an explicit `+` prefix for non-negative values. */
export function formatSignedDb(db: number, unit = ' dB'): string {
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)}${unit}`;
}
