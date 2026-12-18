// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../domain/sources/live-slot.js';
import { LiveSlotManager } from './live-slot-manager.js';

describe('LiveSlotManager', () => {
  it('propagates shared transform config across all slots while isolating per-slot parameters', () => {
    const mgr = new LiveSlotManager();
    const first = mgr.getSlot();
    const second = mgr.addSlot({ name: 'Delay Stack', measurementChannel: 2 });

    expect(mgr.getSlots()).toHaveLength(2);
    expect(mgr.collectActivePhysicalChannels()).toEqual([0, 1, 2, 1]);

    // Shared parameter (`fftSize`) applies to both slots; per-slot (`gainDb`) affects only targetSlotId
    mgr.applyMeasurementConfigPartial({ fftSize: 8192, gainDb: 6.5 }, second.id);
    expect(mgr.getSlot(first.id).config.fftSize).toBe(8192);
    expect(mgr.getSlot(second.id).config.fftSize).toBe(8192);
    expect(mgr.getSlot(first.id).config.gainDb).toBe(0);
    expect(mgr.getSlot(second.id).config.gainDb).toBe(6.5);

    mgr.setGlobalReferenceChannel(3);
    expect(mgr.collectActivePhysicalChannels()).toEqual([0, 3, 2, 3]);

    expect(mgr.removeSlot(second.id)).toBe(true);
    expect(mgr.removeSlot(first.id)).toBe(false);
  });

  it('builds valid skeleton frames and manages per-slot calibration labels', () => {
    const slot = createDefaultLiveSlot('live-aux', 1);
    const skeleton = createSkeletonLiveFrame(slot);
    expect(skeleton.id).toBe('live-aux');
    expect(skeleton.freqData.length).toBe(slot.config.fftSize / 2 + 1);
    expect(skeleton.timeData.length).toBe(slot.config.fftSize);

    const mgr = new LiveSlotManager();
    mgr.setCalibrationLabel('live-measurement', 'ECM8000 (120 pts)');
    expect(mgr.getCalibrationLabel('live-measurement')).toBe('ECM8000 (120 pts)');
    mgr.clearCalibrationLabel('live-measurement');
    expect(mgr.getCalibrationLabel('live-measurement')).toBeNull();
  });
});
