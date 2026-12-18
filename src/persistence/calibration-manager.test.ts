// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultLiveSlot } from '../domain/sources/live-slot.js';
import type { LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';
import { CalibrationManager, type CalibrationEngineTarget } from './calibration-manager.js';
import type { StoredCalibrationFile } from './session-storage.js';

const dbMocks = vi.hoisted(() => ({
  loadAllCalibrationFilesFromDb: vi.fn<() => Promise<StoredCalibrationFile[]>>(async () => []),
  saveCalibrationFileToDb: vi.fn(async () => {}),
  deleteCalibrationFileFromDb: vi.fn(async () => {}),
}));

vi.mock('./session-storage.js', () => ({
  loadAllCalibrationFilesFromDb: dbMocks.loadAllCalibrationFilesFromDb,
  saveCalibrationFileToDb: dbMocks.saveCalibrationFileToDb,
  deleteCalibrationFileFromDb: dbMocks.deleteCalibrationFileFromDb,
}));

function createMockEngine(initialSlots: LiveMeasurementSlotConfig[]): CalibrationEngineTarget & {
  slots: LiveMeasurementSlotConfig[];
  loadCalibrationFile: ReturnType<
    typeof vi.fn<(text: string, name: string, slotId: string) => void>
  >;
  clearCalibration: ReturnType<typeof vi.fn<(slotId: string) => void>>;
  updateLiveSlot: ReturnType<
    typeof vi.fn<(slotId: string, partial: { readonly activeCalibrationId: string | null }) => void>
  >;
} {
  const slots = initialSlots.map((s) => ({ ...s }));
  const updateLiveSlot = vi.fn<
    (slotId: string, partial: { readonly activeCalibrationId: string | null }) => void
  >((slotId, partial) => {
    const idx = slots.findIndex((s) => s.id === slotId);
    if (idx >= 0) {
      slots[idx] = { ...slots[idx], ...partial };
    }
  });
  return {
    slots,
    getLiveSlots: () => slots,
    updateLiveSlot,
    loadCalibrationFile: vi.fn<(text: string, name: string, slotId: string) => void>(),
    clearCalibration: vi.fn<(slotId: string) => void>(),
  };
}

describe('CalibrationManager', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('hydrates stored calibrations and syncs valid vs orphaned slot assignments on engine', async () => {
    const calA: StoredCalibrationFile = {
      id: 'cal-ecm8000.cal',
      name: 'ecm8000.cal',
      text: '100 0.4\n1000 0.0\n10000 -1.2',
      pointCount: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    dbMocks.loadAllCalibrationFilesFromDb.mockResolvedValueOnce([calA]);

    const slotMatched = { ...createDefaultLiveSlot(), id: 'slot-1', activeCalibrationId: calA.id };
    const slotOrphan = {
      ...createDefaultLiveSlot(),
      id: 'slot-2',
      activeCalibrationId: 'cal-missing.cal',
    };
    const engine = createMockEngine([slotMatched, slotOrphan]);

    const mgr = new CalibrationManager();
    const loaded = await mgr.hydrateAndSyncEngine(engine);

    expect(loaded).toEqual([calA]);
    expect(mgr.getAll()).toEqual([calA]);
    expect(engine.loadCalibrationFile).toHaveBeenCalledTimes(1);
    expect(engine.loadCalibrationFile).toHaveBeenCalledWith(calA.text, calA.name, 'slot-1');
    expect(engine.updateLiveSlot).toHaveBeenCalledWith('slot-2', { activeCalibrationId: null });
    expect(engine.slots[1].activeCalibrationId).toBeNull();
  });

  it('uploads, selects, clears, and deletes calibration files across all referencing slots', async () => {
    const slot1 = { ...createDefaultLiveSlot(), id: 'slot-1' };
    const slot2 = { ...createDefaultLiveSlot(), id: 'slot-2' };
    const engine = createMockEngine([slot1, slot2]);
    const mgr = new CalibrationManager();

    const file = new File(['200 -0.5\n1000 0.0\n8000 1.0\n'], 'M30 Batch 1.cal', {
      type: 'text/plain',
    });
    const uploaded = await mgr.uploadFileForSlot('slot-1', file, engine);

    expect(uploaded.id).toBe('cal-M30_Batch_1.cal');
    expect(uploaded.pointCount).toBe(3);
    expect(dbMocks.saveCalibrationFileToDb).toHaveBeenCalledWith(uploaded);
    expect(engine.slots[0].activeCalibrationId).toBe(uploaded.id);
    expect(engine.loadCalibrationFile).toHaveBeenCalledWith(
      uploaded.text,
      'M30 Batch 1.cal',
      'slot-1',
    );

    // Select for slot 2 then clear
    mgr.selectForSlot('slot-2', uploaded.id, engine);
    expect(engine.slots[1].activeCalibrationId).toBe(uploaded.id);
    expect(engine.loadCalibrationFile).toHaveBeenCalledWith(
      uploaded.text,
      'M30 Batch 1.cal',
      'slot-2',
    );

    mgr.selectForSlot('slot-1', null, engine);
    expect(engine.slots[0].activeCalibrationId).toBeNull();
    expect(engine.clearCalibration).toHaveBeenCalledWith('slot-1');

    // Delete clears slot 2 (which still references uploaded.id) and removes from DB + list
    mgr.deleteCalibration(uploaded.id, engine);
    expect(mgr.getAll()).toHaveLength(0);
    expect(dbMocks.deleteCalibrationFileFromDb).toHaveBeenCalledWith(uploaded.id);
    expect(engine.slots[1].activeCalibrationId).toBeNull();
    expect(engine.clearCalibration).toHaveBeenCalledWith('slot-2');
  });
});
