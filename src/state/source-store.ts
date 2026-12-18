// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Central reactive store coordinating live telemetry, stored traces, Virtual EQs,
 * Math Unions, undo/redo history, and IndexedDB persistence.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { ReactiveUndoStore } from 'stagebus/state';
import { createId } from 'stagebus/utils';
import { applyFeedbackNotchToEqList } from '../domain/sources/auto-eq-matcher.js';
import { DerivedSourceEvaluator } from '../domain/sources/derived-source-evaluator.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import { normalizeEqSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import {
  buildCapturedStoredSource,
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
import { LiveTelemetryFeed, type SetLiveFramesOptions } from './live-telemetry-feed.js';
import {
  type AuthoredSourcesState,
  EqDragAutosaveCoordinator,
  type SourcePersistenceAdapter,
  defaultPersistenceAdapter,
  syncAuthoredDiffToPersistence,
  updateInList,
} from './source-store-persistence.js';

export type { SourcePersistenceAdapter } from './source-store-persistence.js';

/** Category of change emitted by `SourceStore` to subscribers. */
export type SourceChangeKind = 'live' | 'authored' | 'selection';
/** Callback invoked when `SourceStore` state or selection changes. */
export type SourceStoreListener = (kind: SourceChangeKind) => void;

/** Returns `true` when `id` identifies a live measurement slot source. */
export function isLiveSourceId(id: string): boolean {
  return id.startsWith('live-');
}

/**
 * Stateful coordinator managing live measurement frames alongside undoable,
 * persisted stored traces, Virtual EQ sources, and Math Union sources.
 */
export class SourceStore {
  private readonly telemetry = new LiveTelemetryFeed();
  private readonly evaluator = new DerivedSourceEvaluator();
  private selectedSourceId = 'live-measurement';

  private readonly authoredStore = new ReactiveUndoStore<AuthoredSourcesState>({
    storedSources: [],
    eqSources: [],
    unionSources: [],
  });

  private readonly persistence: SourcePersistenceAdapter;
  private readonly listeners = new Set<SourceStoreListener>();
  private readonly eqDragAutosave: EqDragAutosaveCoordinator;
  private authoredRevision = 0;

  constructor(persistence: SourcePersistenceAdapter = defaultPersistenceAdapter) {
    this.persistence = persistence;
    this.eqDragAutosave = new EqDragAutosaveCoordinator(() => this.persistence.saveEq);
  }

  public get revision(): number {
    return this.authoredRevision;
  }

  private get storedSources(): readonly SourceData[] {
    return this.authoredStore.state.storedSources;
  }

  private get eqSources(): readonly EqualizerSourceConfig[] {
    return this.authoredStore.state.eqSources;
  }

  private get unionSources(): readonly UnionSourceConfig[] {
    return this.authoredStore.state.unionSources;
  }

  get canUndo(): boolean {
    return this.authoredStore.canUndo;
  }

  get canRedo(): boolean {
    return this.authoredStore.canRedo;
  }

  endTransaction(): void {
    this.authoredStore.endTransaction();
  }

  undo(): boolean {
    const prev = this.authoredStore.state;
    if (!this.authoredStore.undo()) return false;
    this.eqDragAutosave.cancel();
    syncAuthoredDiffToPersistence(this.persistence, prev, this.authoredStore.state);
    this.ensureValidSelectedSourceId();
    this.notify('authored');
    return true;
  }

  redo(): boolean {
    const prev = this.authoredStore.state;
    if (!this.authoredStore.redo()) return false;
    this.eqDragAutosave.cancel();
    syncAuthoredDiffToPersistence(this.persistence, prev, this.authoredStore.state);
    this.ensureValidSelectedSourceId();
    this.notify('authored');
    return true;
  }

  subscribe(listener: SourceStoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(kind: SourceChangeKind): void {
    if (kind !== 'live') {
      this.authoredRevision++;
    }
    for (const listener of this.listeners) {
      listener(kind);
    }
  }

  async loadFromPersistence(): Promise<void> {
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
      this.authoredStore.replace(
        {
          storedSources: loadedStored.length > 0 ? loadedStored : this.storedSources,
          eqSources: loadedEq.length > 0 ? loadedEq.map(normalizeEqSourceConfig) : this.eqSources,
          unionSources: loadedUnion.length > 0 ? loadedUnion : this.unionSources,
        },
        false,
      );
      changed = true;
    }

    if (this.ensureValidSelectedSourceId()) {
      changed = true;
    }

    if (changed) {
      this.notify('authored');
    }
  }

  ensureValidSelectedSourceId(): boolean {
    if (isLiveSourceId(this.selectedSourceId)) {
      return false;
    }
    const exists =
      this.storedSources.some((s) => s.id === this.selectedSourceId) ||
      this.eqSources.some((s) => s.id === this.selectedSourceId) ||
      this.unionSources.some((s) => s.id === this.selectedSourceId);
    if (!exists) {
      this.selectedSourceId = this.telemetry.getLiveSources()[0]?.id ?? 'live-measurement';
      return true;
    }
    return false;
  }

  getActiveLiveSourceId(): string {
    if (isLiveSourceId(this.selectedSourceId)) {
      return this.selectedSourceId;
    }
    return this.telemetry.getLiveSources()[0]?.id ?? 'live-measurement';
  }

  getLiveSources(): readonly SourceData[] {
    return this.telemetry.getLiveSources();
  }

  getLiveSource(id?: string): SourceData | null {
    return this.telemetry.getLiveSource(id ?? this.getActiveLiveSourceId());
  }

  getLiveSourceVisible(id: string = 'live-measurement'): boolean {
    return this.telemetry.getLiveSourceVisible(id);
  }

  setLiveSourceVisible(visible: boolean, id: string = 'live-measurement'): void {
    this.toggleVisibility(id, visible);
  }

  removeLiveSource(id: string): void {
    this.telemetry.removeLiveSource(id);
    if (this.selectedSourceId === id) {
      this.selectedSourceId = this.telemetry.getLiveSources()[0]?.id ?? 'live-measurement';
    }
    this.notify('selection');
  }

  getStoredSources(): readonly SourceData[] {
    return this.storedSources;
  }

  getEqSources(): readonly EqualizerSourceConfig[] {
    return this.eqSources;
  }

  getUnionSources(): readonly UnionSourceConfig[] {
    return this.unionSources;
  }

  getSelectedSourceId(): string {
    return this.selectedSourceId;
  }

  setSelectedSourceId(id: string): void {
    if (this.selectedSourceId === id) return;
    this.selectedSourceId = id;
    this.notify('selection');
  }

  setLiveFrames(
    frames: readonly SourceData[],
    mixerOnlyTracks?: readonly DetectedFeedbackTrack[],
    options?: SetLiveFramesOptions,
  ): void {
    this.telemetry.setLiveFrames(frames, mixerOnlyTracks, options);
    this.notify('live');
  }

  setLiveFrame(live: SourceData): void {
    this.setLiveFrames([live]);
  }

  getMixerOnlyFeedbackTracks(): readonly DetectedFeedbackTrack[] {
    return this.telemetry.getMixerOnlyFeedbackTracks();
  }

  getFeedbackRingLog(): readonly DetectedFeedbackTrack[] {
    return this.telemetry.getFeedbackRingLog();
  }

  clearFeedbackRingLog(): void {
    if (this.telemetry.clearFeedbackRingLog()) {
      this.notify('live');
    }
  }

  applyFeedbackNotchToEq(track: DetectedFeedbackTrack): string {
    this.eqDragAutosave.cancel();
    let appliedId = '';
    const fallbackLiveId = this.getActiveLiveSourceId();
    this.authoredStore.update((s) => {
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
    this.notify('authored');
    return appliedId;
  }

  getActiveEq(): EqualizerSourceConfig | null {
    return (
      this.eqSources.find((eq) => eq.id === this.selectedSourceId) ??
      this.eqSources.find((eq) => eq.visible) ??
      null
    );
  }

  getAllSources(): SourceData[] {
    return this.evaluator.evaluateAll(
      this.telemetry.getLiveSources(),
      this.storedSources,
      this.eqSources,
      this.unionSources,
    );
  }

  captureCurrentTrace(): SourceData | null {
    const captured = buildCapturedStoredSource(
      this.getAllSources(),
      this.selectedSourceId,
      this.getLiveSource(),
      this.storedSources.length,
    );
    return captured ? this.addStoredSource(captured) : null;
  }

  addStoredSource(source: SourceData): SourceData {
    this.authoredStore.update((s) => ({
      ...s,
      storedSources: [...s.storedSources, source],
    }));
    this.selectedSourceId = source.id;
    void this.persistence.save(source);
    this.notify('authored');
    return source;
  }

  importFrdStoredSource(frdText: string, fileName?: string): SourceData {
    const imported = buildImportedFrdSource(
      frdText,
      fileName,
      this.storedSources.length,
      this.getLiveSource(),
    );
    return this.addStoredSource(imported);
  }

  deleteStoredSource(id: string): void {
    this.authoredStore.update((s) => ({
      ...s,
      storedSources: s.storedSources.filter((item) => item.id !== id),
    }));
    void this.persistence.remove(id);
    if (this.selectedSourceId === id) {
      this.selectedSourceId = this.getActiveLiveSourceId();
    }
    this.notify('authored');
  }

  updateStoredSource(
    id: string,
    partial: Partial<Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs'>>,
    txKey?: string,
  ): void {
    this.authoredStore.update(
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
    this.notify('authored');
  }

  toggleVisibility(id: string, visible: boolean): void {
    if (isLiveSourceId(id)) {
      this.telemetry.setStandaloneLiveVisibility(id, visible);
      this.notify('live');
      return;
    }
    this.eqDragAutosave.cancelIfMatches(id);
    this.authoredStore.update((s) => toggleAuthoredVisibility(s, id, visible, this.persistence));
    this.notify('authored');
  }

  addVirtualEqSource(): EqualizerSourceConfig {
    const newEq = createVirtualEqConfig(this.eqSources.length, this.getActiveLiveSourceId());
    this.authoredStore.update((s) => ({
      ...s,
      eqSources: [...s.eqSources, newEq],
    }));
    this.selectedSourceId = newEq.id;
    void this.persistence.saveEq?.(newEq);
    this.notify('authored');
    return newEq;
  }

  deleteEqSource(id: string): void {
    this.eqDragAutosave.cancelIfMatches(id);
    this.authoredStore.update((s) => ({
      ...s,
      eqSources: s.eqSources.filter((item) => item.id !== id),
    }));
    this.evaluator.evictEq(id);
    void this.persistence.removeEq?.(id);
    if (this.selectedSourceId === id) {
      this.selectedSourceId = this.getActiveLiveSourceId();
    }
    this.notify('authored');
  }

  autoFlattenRoomModesWithEq(eqId: string): void {
    this.eqDragAutosave.cancel();
    const allSources = this.getAllSources();
    this.authoredStore.update((s) => ({
      ...s,
      eqSources: autoFlattenEqInList(s.eqSources, eqId, allSources, this.persistence.saveEq),
    }));
    this.notify('authored');
  }

  setEqTargetSource(eqId: string, targetSourceId: string | null): void {
    this.eqDragAutosave.cancelIfMatches(eqId);
    this.authoredStore.update((s) => ({
      ...s,
      eqSources: updateInList(
        s.eqSources,
        eqId,
        (item) => ({ ...item, targetSourceId }),
        this.persistence.saveEq,
      ),
    }));
    this.notify('authored');
  }

  renameEqSource(eqId: string, name: string): void {
    this.eqDragAutosave.cancelIfMatches(eqId);
    this.authoredStore.update(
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
    this.notify('authored');
  }

  updateEqDsp(eqId: string, patch: SourceDspPatch, txKey?: string): void {
    this.eqDragAutosave.cancel();
    this.authoredStore.update(
      (s) => ({
        ...s,
        eqSources: applyDspPatchToEqList(s.eqSources, eqId, patch, this.persistence.saveEq),
      }),
      txKey,
    );
    this.notify('authored');
  }

  updateEqBand(eqId: string, bandIdx: number, partial: Partial<BiquadSpec>, txKey?: string): void {
    this.eqDragAutosave.cancel();
    this.authoredStore.update(
      (s) => ({
        ...s,
        eqSources: updateBandInEqList(s.eqSources, eqId, bandIdx, partial, this.persistence.saveEq),
      }),
      txKey,
    );
    this.notify('authored');
  }

  dragActiveEqBand(bandIndex: number, frequency: number, gainDb: number, q?: number): void {
    const activeEq =
      this.eqSources.find((eq) => eq.id === this.selectedSourceId) ?? this.eqSources[0];
    if (!activeEq) return;

    this.authoredStore.update(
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
    this.notify('authored');
  }

  endEqBandDrag(): void {
    this.authoredStore.endTransaction();
  }

  flushPendingPersistence(): void {
    this.authoredStore.endTransaction();
    this.eqDragAutosave.flush();
  }

  addUnionSource(): UnionSourceConfig {
    const newUnion = createUnionSourceConfig(
      this.telemetry.getLiveSources(),
      this.storedSources,
      this.unionSources.length,
    );
    this.authoredStore.update((s) => ({
      ...s,
      unionSources: [...s.unionSources, newUnion],
    }));
    this.selectedSourceId = newUnion.id;
    void this.persistence.saveUnion?.(newUnion);
    this.notify('authored');
    return newUnion;
  }

  deleteUnionSource(id: string): void {
    this.authoredStore.update((s) => ({
      ...s,
      unionSources: s.unionSources.filter((item) => item.id !== id),
    }));
    this.evaluator.evictUnion(id);
    void this.persistence.removeUnion?.(id);
    if (this.selectedSourceId === id) {
      this.selectedSourceId = this.getActiveLiveSourceId();
    }
    this.notify('authored');
  }

  updateUnionSource(
    unionId: string,
    partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
  ): void {
    this.authoredStore.update((s) => ({
      ...s,
      unionSources: updateInList(
        s.unionSources,
        unionId,
        (u) => ({ ...u, ...partial }),
        this.persistence.saveUnion,
      ),
    }));
    this.notify('authored');
  }
}
