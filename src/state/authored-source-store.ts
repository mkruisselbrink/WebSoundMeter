// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Undoable authored-sources sub-store (`store.authored`) managing Stored Traces,
 * Virtual Parametric EQs, Math Unions, and IndexedDB persistence.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { ReactiveUndoStore } from 'stagebus/state';
import { createId } from 'stagebus/utils';
import { applyFeedbackNotchToEqList } from '../domain/sources/auto-eq-matcher.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import { normalizeEqSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import {
  buildImportedFrdSource,
  createUnionSourceConfig,
  toggleAuthoredVisibility,
} from './authored-source-factories.js';
import {
  applyDspPatchToEqList,
  autoFlattenEqInList,
  createVirtualEqConfig,
  dragBandInEqList,
  updateBandInEqList,
} from './eq-source-mutations.js';
import {
  type AuthoredSourcesState,
  EqDragAutosaveCoordinator,
  type SourcePersistenceAdapter,
  syncAuthoredDiffToPersistence,
  updateInList,
} from './source-store-persistence.js';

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

/** Undoable persisted sub-store (`store.authored`) for Stored, Virtual EQ, and Union sources. */
export class AuthoredSourceStore {
  private readonly undoStore = new ReactiveUndoStore<AuthoredSourcesState>({
    storedSources: [],
    eqSources: [],
    unionSources: [],
  });
  private readonly eqDragAutosave: EqDragAutosaveCoordinator;

  constructor(
    private readonly persistence: SourcePersistenceAdapter,
    private readonly host: AuthoredSourceStoreHost,
  ) {
    this.eqDragAutosave = new EqDragAutosaveCoordinator(() => this.persistence.saveEq);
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
    this.eqDragAutosave.cancel();
    syncAuthoredDiffToPersistence(this.persistence, prev, this.undoStore.state);
    this.host.ensureValidSelectedSourceId();
    this.host.onAuthoredChange();
    return true;
  }

  public redo(): boolean {
    const prev = this.undoStore.state;
    if (!this.undoStore.redo()) return false;
    this.eqDragAutosave.cancel();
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
        this.eqDragAutosave.cancel();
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
    this.eqDragAutosave.flush();
  }

  public addStored(source: SourceData): SourceData {
    this.undoStore.update((s) => ({
      ...s,
      storedSources: [...s.storedSources, source],
    }));
    this.host.setSelectedIdInternal(source.id);
    void this.persistence.save(source);
    this.host.onAuthoredChange();
    return source;
  }

  public importFrd(frdText: string, fileName?: string): SourceData {
    const imported = buildImportedFrdSource(
      frdText,
      fileName,
      this.stored.length,
      this.host.getActiveLiveSource(),
    );
    return this.addStored(imported);
  }

  public deleteStored(id: string): void {
    this.undoStore.update((s) => ({
      ...s,
      storedSources: s.storedSources.filter((item) => item.id !== id),
    }));
    void this.persistence.remove(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onAuthoredChange();
  }

  public updateStored(
    id: string,
    partial: Partial<Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs'>>,
    txKey?: string,
  ): void {
    this.undoStore.update(
      (s) => ({
        ...s,
        storedSources: updateInList(
          s.storedSources,
          id,
          (item) => ({ ...item, ...partial }),
          this.persistence.save,
        ),
      }),
      txKey,
    );
    this.host.onAuthoredChange();
  }

  public toggleVisibility(id: string, visible: boolean): void {
    this.eqDragAutosave.cancelIfMatches(id);
    this.undoStore.update((s) => toggleAuthoredVisibility(s, id, visible, this.persistence));
    this.host.onAuthoredChange();
  }

  public applyFeedbackNotch(track: DetectedFeedbackTrack): string {
    this.eqDragAutosave.cancel();
    let appliedId = '';
    const fallbackLiveId = this.host.getActiveLiveSourceId();
    this.undoStore.update((s) => {
      const { eqId, updatedEq, nextEqSources } = applyFeedbackNotchToEqList(
        s.eqSources,
        track,
        () => createId('eq'),
        fallbackLiveId,
      );
      appliedId = eqId;
      void this.persistence.saveEq?.(updatedEq);
      return { ...s, eqSources: nextEqSources };
    });
    this.host.onAuthoredChange();
    return appliedId;
  }

  public addEq(): EqualizerSourceConfig {
    const newEq = createVirtualEqConfig(this.eq.length, this.host.getActiveLiveSourceId());
    this.undoStore.update((s) => ({
      ...s,
      eqSources: [...s.eqSources, newEq],
    }));
    this.host.setSelectedIdInternal(newEq.id);
    void this.persistence.saveEq?.(newEq);
    this.host.onAuthoredChange();
    return newEq;
  }

  public deleteEq(id: string): void {
    this.eqDragAutosave.cancelIfMatches(id);
    this.undoStore.update((s) => ({
      ...s,
      eqSources: s.eqSources.filter((item) => item.id !== id),
    }));
    this.host.evictEqEvaluation(id);
    void this.persistence.removeEq?.(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onAuthoredChange();
  }

  public applyAutoFlattenEq(eqId: string, allSources: readonly SourceData[]): void {
    this.eqDragAutosave.cancel();
    this.undoStore.update((s) => ({
      ...s,
      eqSources: autoFlattenEqInList(s.eqSources, eqId, allSources, this.persistence.saveEq),
    }));
    this.host.onAuthoredChange();
  }

  public setEqTarget(eqId: string, targetSourceId: string | null): void {
    this.eqDragAutosave.cancelIfMatches(eqId);
    this.undoStore.update((s) => ({
      ...s,
      eqSources: updateInList(
        s.eqSources,
        eqId,
        (item) => ({ ...item, targetSourceId }),
        this.persistence.saveEq,
      ),
    }));
    this.host.onAuthoredChange();
  }

  public renameEq(eqId: string, name: string): void {
    this.eqDragAutosave.cancelIfMatches(eqId);
    this.undoStore.update(
      (s) => ({
        ...s,
        eqSources: updateInList(
          s.eqSources,
          eqId,
          (item) => ({ ...item, name }),
          this.persistence.saveEq,
        ),
      }),
      `rename-eq-${eqId}`,
    );
    this.host.onAuthoredChange();
  }

  public updateEqDsp(eqId: string, patch: SourceDspPatch, txKey?: string): void {
    this.eqDragAutosave.cancel();
    this.undoStore.update(
      (s) => ({
        ...s,
        eqSources: applyDspPatchToEqList(s.eqSources, eqId, patch, this.persistence.saveEq),
      }),
      txKey,
    );
    this.host.onAuthoredChange();
  }

  public updateEqBand(
    eqId: string,
    bandIdx: number,
    partial: Partial<BiquadSpec>,
    txKey?: string,
  ): void {
    this.eqDragAutosave.cancel();
    this.undoStore.update(
      (s) => ({
        ...s,
        eqSources: updateBandInEqList(s.eqSources, eqId, bandIdx, partial, this.persistence.saveEq),
      }),
      txKey,
    );
    this.host.onAuthoredChange();
  }

  public dragActiveEqBand(bandIndex: number, frequency: number, gainDb: number, q?: number): void {
    const selectedId = this.host.getSelectedSourceId();
    const activeEq = this.eq.find((eq) => eq.id === selectedId) ?? this.eq[0];
    if (!activeEq) return;

    this.undoStore.update(
      (s) => ({
        ...s,
        eqSources: dragBandInEqList(
          s.eqSources,
          activeEq.id,
          bandIndex,
          frequency,
          gainDb,
          q,
          (updated) => this.eqDragAutosave.schedule(updated),
        ),
      }),
      `drag-eq-${activeEq.id}-${bandIndex}`,
    );
    this.host.onAuthoredChange();
  }

  public endEqDrag(): void {
    this.undoStore.endTransaction();
  }

  public addUnion(): UnionSourceConfig {
    const newUnion = createUnionSourceConfig(
      this.host.getLiveSources(),
      this.stored,
      this.union.length,
    );
    this.undoStore.update((s) => ({
      ...s,
      unionSources: [...s.unionSources, newUnion],
    }));
    this.host.setSelectedIdInternal(newUnion.id);
    void this.persistence.saveUnion?.(newUnion);
    this.host.onAuthoredChange();
    return newUnion;
  }

  public deleteUnion(id: string): void {
    this.undoStore.update((s) => ({
      ...s,
      unionSources: s.unionSources.filter((item) => item.id !== id),
    }));
    this.host.evictUnionEvaluation(id);
    void this.persistence.removeUnion?.(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onAuthoredChange();
  }

  public updateUnion(
    unionId: string,
    partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
  ): void {
    this.undoStore.update((s) => ({
      ...s,
      unionSources: updateInList(
        s.unionSources,
        unionId,
        (u) => ({ ...u, ...partial }),
        this.persistence.saveUnion,
      ),
    }));
    this.host.onAuthoredChange();
  }
}
