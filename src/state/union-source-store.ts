// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Focused undo-aware sub-store managing Math / Union derived source configurations.
 */

import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import { createUnionSourceConfig } from './authored-source-factories.js';
import { updateInList } from './source-store-persistence.js';

/** Narrow host contract provided by `AuthoredSourceStore` to `UnionSourceStore`. */
export interface UnionSourceStoreHost {
  readonly getUnion: () => readonly UnionSourceConfig[];
  readonly updateUnionList: (
    updater: (list: readonly UnionSourceConfig[]) => readonly UnionSourceConfig[],
  ) => void;
  readonly getLiveSources: () => readonly SourceData[];
  readonly getStoredSources: () => readonly SourceData[];
  readonly getActiveLiveSourceId: () => string;
  readonly getSelectedSourceId: () => string;
  readonly setSelectedIdInternal: (id: string) => void;
  readonly evictUnionEvaluation: (id: string) => void;
  readonly saveUnion: (union: UnionSourceConfig) => void | Promise<void>;
  readonly removeUnion: (id: string) => void | Promise<void>;
  readonly onChanged: () => void;
}

/** Focused sub-store managing Math Union creation, updates, and deletion. */
export class UnionSourceStore {
  constructor(private readonly host: UnionSourceStoreHost) {}

  public get all(): readonly UnionSourceConfig[] {
    return this.host.getUnion();
  }

  public add(): UnionSourceConfig {
    const newUnion = createUnionSourceConfig(
      this.host.getLiveSources(),
      this.host.getStoredSources(),
      this.host.getUnion().length,
    );
    this.host.updateUnionList((list) => [...list, newUnion]);
    this.host.setSelectedIdInternal(newUnion.id);
    void this.host.saveUnion(newUnion);
    this.host.onChanged();
    return newUnion;
  }

  public delete(id: string): void {
    this.host.updateUnionList((list) => list.filter((item) => item.id !== id));
    this.host.evictUnionEvaluation(id);
    void this.host.removeUnion(id);
    if (this.host.getSelectedSourceId() === id) {
      this.host.setSelectedIdInternal(this.host.getActiveLiveSourceId());
    }
    this.host.onChanged();
  }

  public update(
    unionId: string,
    partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
  ): void {
    this.host.updateUnionList((list) =>
      updateInList(
        list,
        unionId,
        (u) => ({ ...u, ...partial }),
        (u) => this.host.saveUnion(u),
      ),
    );
    this.host.onChanged();
  }
}
