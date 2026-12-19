// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller managing Live Show SPL history logging, CSV export,
 * and Screen Wake Lock lifecycle (`implements SplSessionTarget`).
 */

import { downloadTextFile } from 'stagebus/utils';
import type { AudioEngine } from '../../audio/audio-engine.js';
import type { SplHistoryWindowSec } from '../../domain/spl/spl-history-types.js';
import type { WorkspaceMode } from '../../domain/workspace/types.js';
import { clearSplShowCheckpointsFromDb } from '../../persistence/session-storage.js';
import type { SplSessionTarget } from '../../shared-ui/controller-contracts.js';
import { ScreenWakeLockController } from '../wake-lock.js';

/** Host hooks consumed by `SplSessionController`. */
export interface SplSessionHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getEngine: () => AudioEngine | null;
  readonly isHardwareDisconnected: () => boolean;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
}

/** Manages Show-mode SPL history windowing, log reset, CSV export, and wake lock status. */
export class SplSessionController implements SplSessionTarget {
  public wakeLockActive = false;

  private readonly wakeLock: ScreenWakeLockController;

  constructor(private readonly host: SplSessionHost) {
    this.wakeLock = new ScreenWakeLockController({
      onChange: (active) => {
        if (this.wakeLockActive !== active) {
          this.wakeLockActive = active;
          this.host.notify();
        }
      },
    });
  }

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public get isHardwareDisconnected(): boolean {
    return this.host.isHardwareDisconnected();
  }

  public syncWakeLock(workspaceMode: WorkspaceMode, isPaused: boolean): void {
    void this.wakeLock.setDesired(workspaceMode === 'show' && !isPaused);
  }

  public dispose(): void {
    this.wakeLock.dispose();
  }

  public persistState(urlMode: 'push' | 'replace' | 'none'): void {
    this.host.persistState(urlMode);
  }

  public resetShowLog(): void {
    this.host.getEngine()?.worker.resetSplHistory();
    void clearSplShowCheckpointsFromDb();
  }

  public exportSplCsv(): void {
    this.host.getEngine()?.worker.exportSplCsv();
  }

  public handleCsvExported(csvText: string): void {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    downloadTextFile(csvText, `websoundmeter-spl-log-${stamp}.csv`, 'text/csv;charset=utf-8');
  }

  public setSplHistoryWindow(windowSec: SplHistoryWindowSec): void {
    this.host.getEngine()?.worker.setSplHistoryWindow(windowSec);
  }
}
