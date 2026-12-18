// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { SPL_TIER_B_CAPACITY } from './spl-history-types.js';
import { extractChronologicalRows, formatSplHistoryCsv } from './spl-csv-export.js';
import { TierBRingBuffers } from './spl-ring-buffers.js';

describe('spl-csv-export', () => {
  it('extracts chronological rows across wrap-around boundaries and computes 5m Leq', () => {
    const tierB = new TierBRingBuffers();
    tierB.head = SPL_TIER_B_CAPACITY - 2;
    tierB.count = 4;

    // Populate 4 chronological entries spanning the ring wrap boundary
    const baseStart = (tierB.head - tierB.count + SPL_TIER_B_CAPACITY) % SPL_TIER_B_CAPACITY;
    for (let i = 0; i < 4; i++) {
      const idx = (baseStart + i) % SPL_TIER_B_CAPACITY;
      tierB.energyA[idx] = 0.01;
      tierB.shortDbA[idx] = 80 + i;
      tierB.shortDbC[idx] = 82 + i;
      tierB.leq1mDbA[idx] = 80.5;
      tierB.leq1mDbC[idx] = 82.5;
      tierB.leq15mDbA[idx] = 79.0;
      tierB.leq60mDbA[idx] = 78.0;
      tierB.peakDb[idx] = 95 + i;
    }

    const nowMs = Date.UTC(2026, 5, 1, 12, 0, 10);
    const rows = extractChronologicalRows(tierB, 100, nowMs);
    expect(rows).toHaveLength(4);
    expect(rows[0].elapsedSec).toBe(1);
    expect(rows[0].lafDb).toBe(80);
    expect(rows[3].lafDb).toBe(83);
    expect(rows[3].timestampIso).toBe('2026-06-01T12:00:10.000Z');
  });

  it('quotes slot names containing commas when formatting CSV output', () => {
    const csv = formatSplHistoryCsv([
      {
        slotId: 'live-1',
        slotName: 'FOH, Left',
        tracker: {
          getChronologicalRows: () => [
            {
              timestampIso: '2026-06-01T12:00:00.000Z',
              elapsedSec: 1,
              lafDb: 84.2,
              lcfDb: 87.1,
              laeq1mDb: 83.9,
              lceq1mDb: 86.4,
              laeq5mDb: 82.5,
              laeq15mDb: 81.8,
              laeq60mDb: 80.0,
              lpeakDb: 99.3,
            },
          ],
        },
      },
    ]);

    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('timestamp_iso,elapsed_sec,slot_id,slot_name');
    expect(lines[1]).toContain('live-1,"FOH, Left",84.2,87.1,83.9,86.4,82.5,81.8,80.0,99.3');
  });
});
