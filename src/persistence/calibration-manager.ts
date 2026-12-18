// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Microphone calibration library manager coordinating IndexedDB storage (`calibration-curves`)
 * and per-slot calibration application on `AudioEngine`.
 */

import { parseCalibrationFile } from 'stagebus/acoustics';
import type { LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';
import {
  type StoredCalibrationFile,
  deleteCalibrationFileFromDb,
  loadAllCalibrationFilesFromDb,
  saveCalibrationFileToDb,
} from './session-storage.js';

/** Minimal engine contract required by `CalibrationManager` to sync slot calibrations. */
export interface CalibrationEngineTarget {
  getLiveSlots(): readonly LiveMeasurementSlotConfig[];
  updateLiveSlot(slotId: string, partial: { readonly activeCalibrationId: string | null }): void;
  loadCalibrationFile(text: string, name: string, slotId: string): void;
  clearCalibration(slotId: string): void;
}

/**
 * Manages stored microphone calibration curves in IndexedDB and applies
 * selected calibration files to live measurement slots.
 */
export class CalibrationManager {
  private calibrations: StoredCalibrationFile[] = [];

  getAll(): readonly StoredCalibrationFile[] {
    return this.calibrations;
  }

  async hydrateAndSyncEngine(
    engine: CalibrationEngineTarget | null,
  ): Promise<StoredCalibrationFile[]> {
    const loaded = await loadAllCalibrationFilesFromDb();
    this.calibrations = loaded;

    if (engine) {
      for (const slot of engine.getLiveSlots()) {
        if (slot.activeCalibrationId) {
          const match = loaded.find((c) => c.id === slot.activeCalibrationId);
          if (match) {
            engine.loadCalibrationFile(match.text, match.name, slot.id);
          } else {
            engine.updateLiveSlot(slot.id, { activeCalibrationId: null });
          }
        }
      }
    }

    return loaded;
  }

  async uploadFileForSlot(
    slotId: string,
    file: File,
    engine: CalibrationEngineTarget | null,
  ): Promise<StoredCalibrationFile> {
    const text = await file.text();
    const parsed = parseCalibrationFile(text, file.name);
    const id = `cal-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const record: StoredCalibrationFile = {
      id,
      name: file.name,
      text,
      pointCount: parsed.points.length,
      createdAt: new Date().toISOString(),
    };
    this.calibrations = [...this.calibrations.filter((c) => c.id !== id), record];
    void saveCalibrationFileToDb(record);
    engine?.updateLiveSlot(slotId, { activeCalibrationId: id });
    engine?.loadCalibrationFile(text, file.name, slotId);
    return record;
  }

  selectForSlot(
    slotId: string,
    calibrationId: string | null,
    engine: CalibrationEngineTarget | null,
  ): void {
    engine?.updateLiveSlot(slotId, { activeCalibrationId: calibrationId });
    if (!calibrationId) {
      engine?.clearCalibration(slotId);
    } else {
      const found = this.calibrations.find((c) => c.id === calibrationId);
      if (found) {
        engine?.loadCalibrationFile(found.text, found.name, slotId);
      }
    }
  }

  deleteCalibration(calibrationId: string, engine: CalibrationEngineTarget | null): void {
    this.calibrations = this.calibrations.filter((c) => c.id !== calibrationId);
    void deleteCalibrationFileFromDb(calibrationId);
    if (engine) {
      for (const slot of engine.getLiveSlots()) {
        if (slot.activeCalibrationId === calibrationId) {
          engine.updateLiveSlot(slot.id, { activeCalibrationId: null });
          engine.clearCalibration(slot.id);
        }
      }
    }
  }
}
