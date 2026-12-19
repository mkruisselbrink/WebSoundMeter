// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Focused undo-aware sub-store managing Virtual Parametric EQ / Crossover sources,
 * feedback notch insertion, room-mode flattening, and debounced drag autosave.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { createId } from 'stagebus/utils';
import type { DetectedFeedbackTrack } from '../domain/feedback/types.js';
import { applyFeedbackNotchToEqList } from '../domain/sources/auto-eq-matcher.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import {
  applyDspPatchToEqList,
  autoFlattenEqInList,
  createVirtualEqConfig,
  dragBandInEqList,
  updateBandInEqList,
} from './eq-source-mutations.js';
import { EqDragAutosaveCoordinator, updateInList } from './source-store-persistence.js';

/** Narrow host contract provided by `AuthoredSourceStore` to `VirtualEqStore`. */
export interface VirtualEqStoreHost {
  readonly getEq: () => readonly EqualizerSourceConfig[];
  readonly updateEqList: (
    updater: (list: readonly EqualizerSourceConfig[]) => readonly EqualizerSourceConfig[],
    txKey?: string,
  ) => void;
  readonly endTransaction: () => void;
  readonly getActiveLiveSourceId: () => string;
  readonly getSelectedSourceId: () => string;
  readonly setSelectedIdInternal: (id: string) => void;
  readonly evictEqEvaluation: (id: string) => void;
  readonly getSaveEq: () => ((eq: EqualizerSourceConfig) => void | Promise<void>) | undefined;
  readonly removeEq: (id: string) => void | Promise<void>;
  readonly onChanged: () => void;
}

/** Focused sub-store managing Virtual EQ CRUD, notch insertion, band edits, and drag autosave. */
export class VirtualEqStore {
  private readonly dragAutosave: EqDragAutosaveCoordinator;

  constructor(private readonly host: VirtualEqStoreHost) {
    this.dragAutosave = new EqDragAutosaveCoordinator(() => this.host.getSaveEq());
  }

  public get all(): readonly EqualizerSourceConfig[] {
    return this.host.getEq();
  }

  public cancelAutosave(): void {
    this.dragAutosave.cancel();
  }

  public cancelAutosaveIfMatches(eqId: string): void {
    this.dragAutosave.cancelIfMatches(eqId);
  }

  public flushAutosave(): void {
    this.dragAutosave.flush();
  }

  public applyFeedbackNotch(track: DetectedFeedbackTrack): string {
    this.dragAutosave.cancel();
    let appliedId = '';
    const fallbackLiveId = this.host.getActiveLiveSourceId();
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList((list) => {
      const { eqId, updatedEq, nextEqSources } = applyFeedbackNotchToEqList(
        list,
        track,
        () => createId('eq'),
        fallbackLiveId,
      );
      appliedId = eqId;
      void saveEq?.(updatedEq);
      return nextEqSources;
    });
    this.host.onChanged();
    return appliedId;
  }

  public add(): EqualizerSourceConfig {
    const newEq = createVirtualEqConfig(
      this.host.getEq().length,
      this.host.getActiveLiveSourceId(),
    );
    this.host.updateEqList((list) => [...list, newEq]);
    this.host.setSelectedIdInternal(newEq.id);
    void this.host.getSaveEq()?.(newEq);
    this.host.onChanged();
    return newEq;
  }

  public delete(id: string): void {
    this.dragAutosave.cancelIfMatches(id);
    this.host.updateEqList((list) => list.filter((item) => item.id !== id));
    this.host.evictEqEvaluation(id);
    void this.host.removeEq(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onChanged();
  }

  public applyAutoFlatten(eqId: string, allSources: readonly SourceData[]): void {
    this.dragAutosave.cancel();
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList((list) => autoFlattenEqInList(list, eqId, allSources, saveEq));
    this.host.onChanged();
  }

  public setTarget(eqId: string, targetSourceId: string | null): void {
    this.dragAutosave.cancelIfMatches(eqId);
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList((list) =>
      updateInList(list, eqId, (item) => ({ ...item, targetSourceId }), saveEq),
    );
    this.host.onChanged();
  }

  public rename(eqId: string, name: string): void {
    this.dragAutosave.cancelIfMatches(eqId);
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList(
      (list) => updateInList(list, eqId, (item) => ({ ...item, name }), saveEq),
      `rename-eq-${eqId}`,
    );
    this.host.onChanged();
  }

  public updateDsp(eqId: string, patch: SourceDspPatch, txKey?: string): void {
    this.dragAutosave.cancel();
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList((list) => applyDspPatchToEqList(list, eqId, patch, saveEq), txKey);
    this.host.onChanged();
  }

  public updateBand(
    eqId: string,
    bandIdx: number,
    partial: Partial<BiquadSpec>,
    txKey?: string,
  ): void {
    this.dragAutosave.cancel();
    const saveEq = this.host.getSaveEq();
    this.host.updateEqList(
      (list) => updateBandInEqList(list, eqId, bandIdx, partial, saveEq),
      txKey,
    );
    this.host.onChanged();
  }

  public dragActiveBand(bandIndex: number, frequency: number, gainDb: number, q?: number): void {
    const selectedId = this.host.getSelectedSourceId();
    const eqList = this.host.getEq();
    const activeEq = eqList.find((eq) => eq.id === selectedId) ?? eqList[0];
    if (!activeEq) return;

    this.host.updateEqList(
      (list) =>
        dragBandInEqList(list, activeEq.id, bandIndex, frequency, gainDb, q, (updated) =>
          this.dragAutosave.schedule(updated),
        ),
      `drag-eq-${activeEq.id}-${bandIndex}`,
    );
    this.host.onChanged();
  }

  public endDrag(): void {
    this.host.endTransaction();
  }
}
