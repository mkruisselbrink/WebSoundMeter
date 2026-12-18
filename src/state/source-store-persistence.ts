// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Persistence adapters, collection diff synchronization, and debounced EQ drag
 * autosave helpers used by `SourceStore`.
 */

import { DebouncedAutosave } from 'stagebus/state';
import type { EqualizerSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import {
  deleteEqSourceFromDb,
  deleteStoredTraceFromDb,
  deleteUnionSourceFromDb,
  loadAllEqSourcesFromDb,
  loadAllStoredTracesFromDb,
  loadAllUnionSourcesFromDb,
  saveEqSourceToDb,
  saveStoredTraceToDb,
  saveUnionSourceToDb,
} from '../persistence/session-storage.js';

/** Persistence backend interface for loading, saving, and deleting authored sources. */
export interface SourcePersistenceAdapter {
  readonly loadAll: () => Promise<SourceData[]>;
  readonly save: (source: SourceData) => void | Promise<void>;
  readonly remove: (id: string) => void | Promise<void>;
  readonly loadAllEq?: () => Promise<EqualizerSourceConfig[]>;
  readonly saveEq?: (eq: EqualizerSourceConfig) => void | Promise<void>;
  readonly removeEq?: (id: string) => void | Promise<void>;
  readonly loadAllUnion?: () => Promise<UnionSourceConfig[]>;
  readonly saveUnion?: (union: UnionSourceConfig) => void | Promise<void>;
  readonly removeUnion?: (id: string) => void | Promise<void>;
}

/** Undoable authored state managed by `SourceStore`. */
export interface AuthoredSourcesState {
  readonly storedSources: readonly SourceData[];
  readonly eqSources: readonly EqualizerSourceConfig[];
  readonly unionSources: readonly UnionSourceConfig[];
}

function deleteUnionSourceToDbFallback(id: string): Promise<void> {
  return deleteUnionSourceFromDb(id);
}

/** Default IndexedDB persistence adapter for WebSoundMeter authored sources. */
export const defaultPersistenceAdapter: SourcePersistenceAdapter = {
  loadAll: loadAllStoredTracesFromDb,
  save: saveStoredTraceToDb,
  remove: deleteStoredTraceFromDb,
  loadAllEq: loadAllEqSourcesFromDb,
  saveEq: saveEqSourceToDb,
  removeEq: deleteEqSourceFromDb,
  loadAllUnion: loadAllUnionSourcesFromDb,
  saveUnion: saveUnionSourceToDb,
  removeUnion: deleteUnionSourceToDbFallback,
};

/** Updates the matching item in `list` and forwards it to `onPersist`. */
export function updateInList<T extends { id: string }>(
  list: readonly T[],
  id: string,
  updater: (item: T) => T,
  onPersist?: (updated: T) => void | Promise<void>,
): T[] {
  return list.map((item) => {
    if (item.id !== id) return item;
    const updated = updater(item);
    void onPersist?.(updated);
    return updated;
  });
}

function syncCollectionDiff<T extends { id: string }>(
  prev: readonly T[],
  next: readonly T[],
  save?: (item: T) => void | Promise<void>,
  remove?: (id: string) => void | Promise<void>,
): void {
  const nextIds = new Set(next.map((item) => item.id));
  for (const item of prev) {
    if (!nextIds.has(item.id)) void remove?.(item.id);
  }
  const prevById = new Map(prev.map((item) => [item.id, item]));
  for (const item of next) {
    if (prevById.get(item.id) !== item) void save?.(item);
  }
}

/** Persists added, updated, and deleted authored sources after undo/redo transitions. */
export function syncAuthoredDiffToPersistence(
  persistence: SourcePersistenceAdapter,
  prev: AuthoredSourcesState,
  next: AuthoredSourcesState,
): void {
  syncCollectionDiff(prev.storedSources, next.storedSources, persistence.save, persistence.remove);
  syncCollectionDiff(prev.eqSources, next.eqSources, persistence.saveEq, persistence.removeEq);
  syncCollectionDiff(
    prev.unionSources,
    next.unionSources,
    persistence.saveUnion,
    persistence.removeUnion,
  );
}

/** Coordinates leading-edge + 150 ms debounced EQ autosave during pointer drags. */
export class EqDragAutosaveCoordinator {
  private readonly autosave: DebouncedAutosave;
  private pendingDraggedEq: EqualizerSourceConfig | null = null;
  private readonly saveEq: () => ((eq: EqualizerSourceConfig) => void | Promise<void>) | undefined;

  constructor(getSaveEq: () => ((eq: EqualizerSourceConfig) => void | Promise<void>) | undefined) {
    this.saveEq = getSaveEq;
    this.autosave = new DebouncedAutosave({
      delayMs: 150,
      save: () => {
        const toSave = this.pendingDraggedEq;
        this.pendingDraggedEq = null;
        if (toSave) {
          return this.saveEq()?.(toSave);
        }
        return undefined;
      },
    });
  }

  schedule(updated: EqualizerSourceConfig): void {
    if (!this.autosave.pending) {
      void this.saveEq()?.(updated);
      this.pendingDraggedEq = null;
      this.autosave.schedule();
    } else {
      this.pendingDraggedEq = updated;
    }
  }

  cancel(): void {
    this.autosave.cancel();
    this.pendingDraggedEq = null;
  }

  cancelIfMatches(eqId: string): void {
    if (this.pendingDraggedEq?.id === eqId) {
      this.cancel();
    }
  }

  flush(): void {
    void this.autosave.flush();
  }
}
