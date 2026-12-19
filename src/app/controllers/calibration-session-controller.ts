// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller managing microphone calibration curves and slot assignments
 * (`implements CalibrationTarget`).
 */

import type { AudioEngineSlotsService } from '../../audio/audio-engine-slots.js';
import type { StoredCalibrationFile } from '../../domain/sources/live-slot.js';
import { CalibrationManager } from '../../persistence/calibration-manager.js';
import type { CalibrationTarget } from '../../shared-ui/controller-contracts.js';

/** Host hooks consumed by `CalibrationSessionController`. */
export interface CalibrationSessionHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getSlotsService: () => AudioEngineSlotsService | null;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
}

/** Manages saved microphone calibration curves and per-slot selection/upload. */
export class CalibrationSessionController implements CalibrationTarget {
  public readonly calibrationMgr = new CalibrationManager();

  constructor(private readonly host: CalibrationSessionHost) {}

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public getSavedCalibrations(): readonly StoredCalibrationFile[] {
    return this.calibrationMgr.getAll();
  }

  public hydrateAndSyncEngine(
    slots: AudioEngineSlotsService | null,
  ): Promise<readonly StoredCalibrationFile[]> {
    return this.calibrationMgr.hydrateAndSyncEngine(slots);
  }

  public selectCalibration(slotId: string, calId: string | null): void {
    this.calibrationMgr.selectForSlot(slotId, calId, this.host.getSlotsService());
    this.host.persistState('none');
    this.host.notify();
  }

  public deleteCalibration(_slotId: string, calId: string): void {
    this.calibrationMgr.deleteCalibration(calId, this.host.getSlotsService());
    this.host.persistState('none');
    this.host.notify();
  }

  public uploadCalibrationFile(slotId: string, file: File): void {
    void this.calibrationMgr
      .uploadFileForSlot(slotId, file, this.host.getSlotsService())
      .then(() => {
        this.host.persistState('none');
        this.host.notify();
      });
  }
}
