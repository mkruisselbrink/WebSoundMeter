// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { SPL_TIER_A_CAPACITY, SPL_TIER_B_CAPACITY } from './spl-history-types.js';
import {
  TierARingBuffers,
  TierBRingBuffers,
  createCurveSlidingSums,
  recomputeCurveSums,
  updateSlidingSumsForCurve,
} from './spl-ring-buffers.js';

describe('spl-ring-buffers', () => {
  it('wraps TierARingBuffers cleanly past capacity and shifts dB offsets', () => {
    const tierA = new TierARingBuffers();
    for (let i = 0; i < SPL_TIER_A_CAPACITY + 25; i++) {
      tierA.pushSample(70 + (i % 10), 75, 68, 69, 80);
    }
    expect(tierA.count).toBe(SPL_TIER_A_CAPACITY);
    expect(tierA.head).toBe(25);

    const lastIdx = (tierA.head - 1 + SPL_TIER_A_CAPACITY) % SPL_TIER_A_CAPACITY;
    const before = tierA.fastDbA[lastIdx];
    tierA.shiftOffsetDb(6.0);
    expect(tierA.fastDbA[lastIdx]).toBeCloseTo(before + 6.0, 5);

    tierA.reset();
    expect(tierA.count).toBe(0);
    expect(tierA.head).toBe(0);
  });

  it('maintains O(1) sliding energy sums matching recomputeCurveSums across evictions', () => {
    const tierB = new TierBRingBuffers();
    const sums = createCurveSlidingSums();
    for (let i = 0; i < 120; i++) {
      const e = 0.001 * ((i % 7) + 1);
      updateSlidingSumsForCurve(sums, tierB.energyA, tierB.head, tierB.count, e);
      tierB.energyA[tierB.head] = e;
      tierB.head = (tierB.head + 1) % SPL_TIER_B_CAPACITY;
      tierB.count++;
    }

    const expected = createCurveSlidingSums();
    recomputeCurveSums(expected, tierB.energyA, tierB.head, tierB.count);
    expect(sums.sum60s).toBeCloseTo(expected.sum60s, 10);
    expect(sums.sum300s).toBeCloseTo(expected.sum300s, 10);
    expect(sums.sum900s).toBeCloseTo(expected.sum900s, 10);
    expect(sums.sum3600s).toBeCloseTo(expected.sum3600s, 10);
  });
});
