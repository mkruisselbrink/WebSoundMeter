// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Undoable authored-sources sub-store (`store.authored`) composing focused
 * `StoredTraceStore`, `VirtualEqStore`, and `UnionSourceStore` slices around a
 * single `ReactiveUndoStore` and IndexedDB persistence adapter.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { ReactiveUndoStore } from 'stagebus/state';
import type { DetectedFeedbackTrack } from '../domain/feedback/types.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import { normalizeEqSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import { toggleAuthoredVisibility } from './authored-source-factories.js';
import {
  type AuthoredSourcesState,
  type SourcePersistenceAdapter,
  syncAuthoredDiffToPersistence,
} from './source-store-persistence.js';
import { StoredTraceStore } from './stored-trace-store.js';
import { UnionSourceStore } from './union-source-store.js';
import { VirtualEqStore } from './virtual-eq-store.js';

/** Host hooks consumed by `AuthoredSourceStore` to coordinate selection, cache eviction, and notifications. */
export interface AuthoredSourceStoreHost {
  readonly getLiveSources: () => readonly SourceData[];
  readonly getActiveLiveSource: () => SourceData | null;
  readonly getActiveLiveSourceId: () => string;
  readonly getSelectedSourceId: () => string;
  readonly setSelectedIdInternal: (id: string) => void;
  readonly ensureValidSelectedSourceId: () => boolean;
  readonly evictEqEvaluation: (id: string) => void;
  readonly evictUnionEvaluation: (id: string) => void;
  readonly onAuthoredChange: () => void;
}

/** Undoable persisted sub-store (`store.authored`) composing Stored, Virtual EQ, and Union stores. */
export class AuthoredSourceStore {
  private readonly undoStore = new ReactiveUndoStore<AuthoredSourcesState>({
    storedSources: [],
    eqSources: [],
    unionSources: [],
  });

  public readonly storedTraces: StoredTraceStore;
  public readonly virtualEqs: VirtualEqStore;
  public readonly unions: UnionSourceStore;

  constructor(
    private readonly persistence: SourcePersistenceAdapter,
    private readonly host: AuthoredSourceStoreHost,
  ) {
    this.storedTraces = new StoredTraceStore({
      getStored: () => this.stored,
      updateStoredList: (updater, txKey) => {
        this.undoStore.update((s) => ({ ...s, storedSources: updater(s.storedSources) }), txKey);
      },
      getActiveLiveSource: () => this.host.getActiveLiveSource(),
      getActiveLiveSourceId: () => this.host.getActiveLiveSourceId(),
      getSelectedSourceId: () => this.host.getSelectedSourceId(),
      setSelectedIdInternal: (id) => this.host.setSelectedIdInternal(id),
      saveStored: (source) => this.persistence.save(source),
      removeStored: (id) => this.persistence.remove(id),
      onChanged: () => this.host.onAuthoredChange(),
    });

    this.virtualEqs = new VirtualEqStore({
      getEq: () => this.eq,
      updateEqList: (updater, txKey) => {
        this.undoStore.update((s) => ({ ...s, eqSources: updater(s.eqSources) }), txKey);
      },
      endTransaction: () => this.undoStore.endTransaction(),
      getActiveLiveSourceId: () => this.host.getActiveLiveSourceId(),
      getSelectedSourceId: () => this.host.getSelectedSourceId(),
      setSelectedIdInternal: (id) => this.host.setSelectedIdInternal(id),
      evictEqEvaluation: (id) => this.host.evictEqEvaluation(id),
      getSaveEq: () => this.persistence.saveEq,
      removeEq: (id) => this.persistence.removeEq?.(id),
      onChanged: () => this.host.onAuthoredChange(),
    });

    this.unions = new UnionSourceStore({
      getUnion: () => this.union,
      updateUnionList: (updater) => {
        this.undoStore.update((s) => ({ ...s, unionSources: updater(s.unionSources) }));
      },
      getLiveSources: () => this.host.getLiveSources(),
      getStoredSources: () => this.stored,
      getActiveLiveSourceId: () => this.host.getActiveLiveSourceId(),
      getSelectedSourceId: () => this.host.getSelectedSourceId(),
      setSelectedIdInternal: (id) => this.host.setSelectedIdInternal(id),
      evictUnionEvaluation: (id) => this.host.evictUnionEvaluation(id),
      saveUnion: (union) => this.persistence.saveUnion?.(union),
      removeUnion: (id) => this.persistence.removeUnion?.(id),
      onChanged: () => this.host.onAuthoredChange(),
    });
  }

  public get stored(): readonly SourceData[] {
    return this.undoStore.state.storedSources;
  }

  public get eq(): readonly EqualizerSourceConfig[] {
    return this.undoStore.state.eqSources;
  }

  public get union(): readonly UnionSourceConfig[] {
    return this.undoStore.state.unionSources;
  }

  public get canUndo(): boolean {
    return this.undoStore.canUndo;
  }

  public get canRedo(): boolean {
    return this.undoStore.canRedo;
  }

  public endTransaction(): void {
    this.undoStore.endTransaction();
  }

  public undo(): boolean {
    const prev = this.undoStore.state;
    if (!this.undoStore.undo()) return false;
    this.virtualEqs.cancelAutosave();
    syncAuthoredDiffToPersistence(this.persistence, prev, this.undoStore.state);
    this.host.ensureValidSelectedSourceId();
    this.host.onAuthoredChange();
    return true;
  }

  public redo(): boolean {
    const prev = this.undoStore.state;
    if (!this.undoStore.redo()) return false;
    this.virtualEqs.cancelAutosave();
    syncAuthoredDiffToPersistence(this.persistence, prev, this.undoStore.state);
    this.host.ensureValidSelectedSourceId();
    this.host.onAuthoredChange();
    return true;
  }

  public async loadFromPersistence(): Promise<void> {
    const [loadedStored, loadedEq, loadedUnion] = await Promise.all([
      this.persistence.loadAll(),
      this.persistence.loadAllEq ? this.persistence.loadAllEq() : Promise.resolve([]),
      this.persistence.loadAllUnion ? this.persistence.loadAllUnion() : Promise.resolve([]),
    ]);

    let changed = false;
    if (loadedStored.length > 0 || loadedEq.length > 0 || loadedUnion.length > 0) {
      if (loadedEq.length > 0) {
        this.virtualEqs.cancelAutosave();
      }
      this.undoStore.replace(
        {
          storedSources: loadedStored.length > 0 ? loadedStored : this.stored,
          eqSources: loadedEq.length > 0 ? loadedEq.map(normalizeEqSourceConfig) : this.eq,
          unionSources: loadedUnion.length > 0 ? loadedUnion : this.union,
        },
        false,
      );
      changed = true;
    }

    if (this.host.ensureValidSelectedSourceId()) {
      changed = true;
    }
    if (changed) {
      this.host.onAuthoredChange();
    }
  }

  public flushPendingPersistence(): void {
    this.undoStore.endTransaction();
    this.virtualEqs.flushAutosave();
  }

  public addStored(source: SourceData): SourceData {
    return this.storedTraces.add(source);
  }

  public importFrd(frdText: string, fileName?: string): SourceData {
    return this.storedTraces.importFrd(frdText, fileName);
  }

  public deleteStored(id: string): void {
    this.storedTraces.delete(id);
  }

  public updateStored(
    id: string,
    partial: Partial<Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs'>>,
    txKey?: string,
  ): void {
    this.storedTraces.update(id, partial, txKey);
  }

  public toggleVisibility(id: string, visible: boolean): void {
    this.virtualEqs.cancelAutosaveIfMatches(id);
    this.undoStore.update((s) => toggleAuthoredVisibility(s, id, visible, this.persistence));
    this.host.onAuthoredChange();
  }

  public applyFeedbackNotch(track: DetectedFeedbackTrack): string {
    return this.virtualEqs.applyFeedbackNotch(track);
  }

  public addEq(): EqualizerSourceConfig {
    return this.virtualEqs.add();
  }

  public deleteEq(id: string): void {
    this.virtualEqs.delete(id);
  }

  public applyAutoFlattenEq(eqId: string, allSources: readonly SourceData[]): void {
    this.virtualEqs.applyAutoFlatten(eqId, allSources);
  }

  public setEqTarget(eqId: string, targetSourceId: string | null): void {
    this.virtualEqs.setTarget(eqId, targetSourceId);
  }

  public renameEq(eqId: string, name: string): void {
    this.virtualEqs.rename(eqId, name);
  }

  public updateEqDsp(eqId: string, patch: SourceDspPatch, txKey?: string): void {
    this.virtualEqs.updateDsp(eqId, patch, txKey);
  }

  public updateEqBand(
    eqId: string,
    bandIdx: number,
    partial: Partial<BiquadSpec>,
    txKey?: string,
  ): void {
    this.virtualEqs.updateBand(eqId, bandIdx, partial, txKey);
  }

  public dragActiveEqBand(bandIndex: number, frequency: number, gainDb: number, q?: number): void {
    this.virtualEqs.dragActiveBand(bandIndex, frequency, gainDb, q);
  }

  public endEqDrag(): void {
    this.virtualEqs.endDrag();
  }

  public addUnion(): UnionSourceConfig {
    return this.unions.add();
  }

  public deleteUnion(id: string): void {
    this.unions.delete(id);
  }

  public updateUnion(
    unionId: string,
    partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
  ): void {
    this.unions.update(unionId, partial);
  }
}
