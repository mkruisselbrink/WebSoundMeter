// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { formatFrequencyHzOrKhz, formatSignedDb, formatSplReadout } from './format.js';

describe('shared-ui format helpers', () => {
  it('formats frequencies below and above 1 kHz consistently', () => {
    expect(formatFrequencyHzOrKhz(630.4)).toBe('630 Hz');
    expect(formatFrequencyHzOrKhz(999.6)).toBe('1000 Hz');
    expect(formatFrequencyHzOrKhz(1000)).toBe('1.00 kHz');
    expect(formatFrequencyHzOrKhz(2480)).toBe('2.48 kHz');
  });

  it('formats SPL readouts and renders em-dash when disconnected or at silence floor', () => {
    expect(formatSplReadout(94.26)).toBe('94.3');
    expect(formatSplReadout(-40)).toBe('—');
    expect(formatSplReadout(94.0, true)).toBe('—');
  });

  it('formats signed dB deltas with optional unit suffix', () => {
    expect(formatSignedDb(8.4)).toBe('+8.4 dB');
    expect(formatSignedDb(8.4, 'dB')).toBe('+8.4dB');
    expect(formatSignedDb(-3.14)).toBe('-3.1 dB');
    expect(formatSignedDb(0)).toBe('+0.0 dB');
  });
});
