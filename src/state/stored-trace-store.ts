// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Focused undo-aware sub-store managing captured and `.frd`-imported Stored Traces.
 */

import type { SourceData } from '../domain/sources/source-data.js';
import { buildImportedFrdSource } from './authored-source-factories.js';
import { updateInList } from './source-store-persistence.js';

/** Narrow host contract provided by `AuthoredSourceStore` to `StoredTraceStore`. */
export interface StoredTraceStoreHost {
  readonly getStored: () => readonly SourceData[];
  readonly updateStoredList: (
    updater: (list: readonly SourceData[]) => readonly SourceData[],
    txKey?: string,
  ) => void;
  readonly getActiveLiveSource: () => SourceData | null;
  readonly getActiveLiveSourceId: () => string;
  readonly getSelectedSourceId: () => string;
  readonly setSelectedIdInternal: (id: string) => void;
  readonly saveStored: (source: SourceData) => void | Promise<void>;
  readonly removeStored: (id: string) => void | Promise<void>;
  readonly onChanged: () => void;
}

/** Focused sub-store managing Stored Trace additions, `.frd` imports, edits, and deletions. */
export class StoredTraceStore {
  constructor(private readonly host: StoredTraceStoreHost) {}

  public get all(): readonly SourceData[] {
    return this.host.getStored();
  }

  public add(source: SourceData): SourceData {
    this.host.updateStoredList((list) => [...list, source]);
    this.host.setSelectedIdInternal(source.id);
    void this.host.saveStored(source);
    this.host.onChanged();
    return source;
  }

  public importFrd(frdText: string, fileName?: string): SourceData {
    const imported = buildImportedFrdSource(
      frdText,
      fileName,
      this.host.getStored().length,
      this.host.getActiveLiveSource(),
    );
    return this.add(imported);
  }

  public delete(id: string): void {
    this.host.updateStoredList((list) => list.filter((item) => item.id !== id));
    void this.host.removeStored(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onChanged();
  }

  public update(
    id: string,
    partial: Partial<Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs'>>,
    txKey?: string,
  ): void {
    this.host.updateStoredList(
      (list) =>
        updateInList(
          list,
          id,
          (item) => ({ ...item, ...partial }),
          (s) => this.host.saveStored(s),
        ),
      txKey,
    );
    this.host.onChanged();
  }
}
