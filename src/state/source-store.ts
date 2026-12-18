// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Central reactive store coordinating live telemetry (`store.live`), selection (`store.selection`),
 * undoable authored sources (`store.authored`), and derived EQ/Union evaluation.
 */

import { DerivedSourceEvaluator } from '../domain/sources/derived-source-evaluator.js';
import type { SourceData } from '../domain/sources/source-data.js';
import { buildCapturedStoredSource } from './authored-source-factories.js';
import { AuthoredSourceStore } from './authored-source-store.js';
import { LiveTelemetryService } from './live-telemetry-service.js';
import { SourceSelectionService, isLiveSourceId } from './source-selection-service.js';
import {
  type SourcePersistenceAdapter,
  defaultPersistenceAdapter,
} from './source-store-persistence.js';

export type { SourcePersistenceAdapter } from './source-store-persistence.js';
export { isLiveSourceId };

/** Category of change emitted by `SourceStore` to subscribers. */
export type SourceChangeKind = 'live' | 'authored' | 'selection';
/** Callback invoked when `SourceStore` state or selection changes. */
export type SourceStoreListener = (kind: SourceChangeKind) => void;

/**
 * Stateful coordinator composing `live`, `selection`, and `authored` sub-services
 * alongside memoized derived source evaluation (`getAllSources()`).
 */
export class SourceStore {
  private readonly evaluator = new DerivedSourceEvaluator();
  private readonly listeners = new Set<SourceStoreListener>();
  private authoredRevision = 0;
  private liveFrameRevision = 0;

  public readonly live: LiveTelemetryService;
  public readonly selection: SourceSelectionService;
  public readonly authored: AuthoredSourceStore;

  constructor(persistence: SourcePersistenceAdapter = defaultPersistenceAdapter) {
    this.live = new LiveTelemetryService(() => this.notify('live'));
    this.selection = new SourceSelectionService({
      getLiveSources: () => this.live.getAll(),
      getStoredSources: () => this.authored.stored,
      getEqSources: () => this.authored.eq,
      getUnionSources: () => this.authored.union,
      onSelectionChange: () => this.notify('selection'),
    });
    this.authored = new AuthoredSourceStore(persistence, {
      getLiveSources: () => this.live.getAll(),
      getActiveLiveSource: () => this.live.get(this.selection.activeLiveId),
      getActiveLiveSourceId: () => this.selection.activeLiveId,
      getSelectedSourceId: () => this.selection.selectedId,
      setSelectedIdInternal: (id) => this.selection.assignInternal(id),
      ensureValidSelectedSourceId: () => this.selection.ensureValid(),
      evictEqEvaluation: (id) => this.evaluator.evictEq(id),
      evictUnionEvaluation: (id) => this.evaluator.evictUnion(id),
      onAuthoredChange: () => this.notify('authored'),
    });
  }

  public get revision(): number {
    return this.authoredRevision;
  }

  public get liveRevision(): number {
    return this.liveFrameRevision;
  }

  public subscribe(listener: SourceStoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(kind: SourceChangeKind): void {
    if (kind === 'live') {
      this.liveFrameRevision++;
    } else {
      this.authoredRevision++;
    }
    for (const listener of this.listeners) {
      listener(kind);
    }
  }

  public loadFromPersistence(): Promise<void> {
    return this.authored.loadFromPersistence();
  }

  public flushPendingPersistence(): void {
    this.authored.flushPendingPersistence();
  }

  public getAllSources(): SourceData[] {
    return this.evaluator.evaluateAll(
      this.live.getAll(),
      this.authored.stored,
      this.authored.eq,
      this.authored.union,
    );
  }

  public toggleVisibility(id: string, visible: boolean): void {
    if (isLiveSourceId(id)) {
      this.live.setStandaloneVisibility(id, visible);
      return;
    }
    this.authored.toggleVisibility(id, visible);
  }

  public removeLiveSource(id: string): void {
    this.live.remove(id);
    if (this.selection.selectedId === id) {
      this.selection.resetToActiveLive();
    }
    this.notify('selection');
  }

  public captureCurrentTrace(): SourceData | null {
    const captured = buildCapturedStoredSource(
      this.getAllSources(),
      this.selection.selectedId,
      this.live.get(this.selection.activeLiveId),
      this.authored.stored.length,
    );
    return captured ? this.authored.addStored(captured) : null;
  }

  public autoFlattenRoomModesWithEq(eqId: string): void {
    this.authored.applyAutoFlattenEq(eqId, this.getAllSources());
  }
}
