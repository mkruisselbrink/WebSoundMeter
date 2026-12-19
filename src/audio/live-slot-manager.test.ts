// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createDefaultLiveSlot, createSkeletonLiveFrame } from '../domain/sources/live-slot.js';
import { buildLiveSlotsSnapshotKey } from '../shared-ui/controller-contracts.js';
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

  it('returns frozen immutable snapshots and produces distinct snapshot keys on every mutation', () => {
    const mgr = new LiveSlotManager();
    const initialSnap = mgr.getSlots();
    expect(Object.isFrozen(initialSnap)).toBe(true);
    expect(Object.isFrozen(initialSnap[0])).toBe(true);
    expect(Object.isFrozen(initialSnap[0].config)).toBe(true);
    expect(mgr.getSlots()).toBe(initialSnap);

    // Mutating returned snapshot throws in strict mode
    expect(() => {
      (initialSnap[0] as { name: string }).name = 'Mutated';
    }).toThrow();
    expect(() => {
      (initialSnap[0].config as { gainDb: number }).gainDb = 99;
    }).toThrow();

    const key0 = buildLiveSlotsSnapshotKey(initialSnap);

    // updateSlot refreshes frozen snapshot and changes snapshot key
    mgr.updateSlot('live-measurement', { name: 'Main Array' });
    const afterRename = mgr.getSlots();
    expect(afterRename).not.toBe(initialSnap);
    expect(Object.isFrozen(afterRename[0])).toBe(true);
    expect(buildLiveSlotsSnapshotKey(afterRename)).not.toBe(key0);

    // applyMeasurementConfigPartial refreshes frozen snapshot and changes snapshot key
    const key1 = buildLiveSlotsSnapshotKey(afterRename);
    mgr.applyMeasurementConfigPartial({ splOffsetDb: 105 }, 'live-measurement');
    const afterConfig = mgr.getSlots();
    expect(afterConfig).not.toBe(afterRename);
    expect(Object.isFrozen(afterConfig[0].config)).toBe(true);
    expect(buildLiveSlotsSnapshotKey(afterConfig)).not.toBe(key1);

    // No-op applyMeasurementConfigPartial keeps identical snapshot reference
    mgr.applyMeasurementConfigPartial({}, 'live-measurement');
    expect(mgr.getSlots()).toBe(afterConfig);

    // addSlot & replaceSlotConfig produce frozen snapshots
    const added = mgr.addSlot({ name: 'Outfill' });
    expect(Object.isFrozen(added)).toBe(true);
    expect(Object.isFrozen(added.config)).toBe(true);
    const afterAdd = mgr.getSlots();
    mgr.replaceSlotConfig(added.id, { ...added.config, delayMs: 7.25 });
    const afterReplace = mgr.getSlots();
    expect(afterReplace).not.toBe(afterAdd);
    expect(Object.isFrozen(mgr.getSlot(added.id).config)).toBe(true);
    expect(mgr.getSlot(added.id).config.delayMs).toBe(7.25);
  });

  it('isolates internal frozen state from caller-owned mutations after setSlots, replaceSlotConfig, and addSlot', () => {
    const mgr = new LiveSlotManager();

    // 1. Mutating caller-owned slot/config after setSlots() must not alias internal slots or leak into addSlot()
    const callerSlot = createDefaultLiveSlot('live-measurement', 0);
    const originalName = callerSlot.name;
    const originalFftSize = callerSlot.config.fftSize;
    mgr.setSlots([callerSlot]);

    (callerSlot as { name: string }).name = 'Leaked Caller Name';
    (callerSlot.config as { fftSize: number }).fftSize = 16384;
    (callerSlot.config as { delayMs: number }).delayMs = 42;

    expect(mgr.getSlot('live-measurement').name).toBe(originalName);
    expect(mgr.getSlot('live-measurement').config.fftSize).toBe(originalFftSize);
    expect(mgr.getSlot('live-measurement').config.delayMs).toBe(0);

    const slotAfterSet = mgr.addSlot({ name: 'Second Mic' });
    expect(slotAfterSet.config.fftSize).toBe(originalFftSize);

    // 2. Mutating caller-owned config after replaceSlotConfig() must not leak into slot 0 or subsequent addSlot()
    const callerCfg = { ...mgr.getSlot('live-measurement').config, fftSize: 8192, delayMs: 3.5 };
    mgr.replaceSlotConfig('live-measurement', callerCfg);

    (callerCfg as { fftSize: number }).fftSize = 32768;
    (callerCfg as { delayMs: number }).delayMs = 99;

    expect(mgr.getSlot('live-measurement').config.fftSize).toBe(8192);
    expect(mgr.getSlot('live-measurement').config.delayMs).toBe(3.5);

    const slotAfterReplace = mgr.addSlot({ name: 'Third Mic' });
    expect(slotAfterReplace.config.fftSize).toBe(8192);

    // 3. Mutating caller-owned partial config after addSlot() must not mutate stored slot
    const partialCfg = { ...callerCfg, gainDb: -4.5 };
    const slotWithPartial = mgr.addSlot({ name: 'Fourth Mic', config: partialCfg });
    (partialCfg as { gainDb: number }).gainDb = 18;
    expect(mgr.getSlot(slotWithPartial.id).config.gainDb).toBe(-4.5);
  });
});
