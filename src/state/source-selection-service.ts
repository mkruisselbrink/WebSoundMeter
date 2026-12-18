// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Source selection and active EQ/live-slot resolution service (`store.selection`).
 */

import type { EqualizerSourceConfig } from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';

/** Returns `true` when `id` identifies a live measurement slot source. */
export function isLiveSourceId(id: string): boolean {
  return id.startsWith('live-');
}

/** Dependencies required by `SourceSelectionService`. */
export interface SourceSelectionDeps {
  readonly getLiveSources: () => readonly SourceData[];
  readonly getStoredSources: () => readonly SourceData[];
  readonly getEqSources: () => readonly EqualizerSourceConfig[];
  readonly getUnionSources: () => readonly UnionSourceConfig[];
  readonly onSelectionChange: () => void;
}

/** Manages the currently selected source ID and fallback resolution (`store.selection`). */
export class SourceSelectionService {
  private selectedSourceId = 'live-measurement';

  constructor(private readonly deps: SourceSelectionDeps) {}

  public get selectedId(): string {
    return this.selectedSourceId;
  }

  public get activeLiveId(): string {
    if (isLiveSourceId(this.selectedSourceId)) {
      return this.selectedSourceId;
    }
    return this.deps.getLiveSources()[0]?.id ?? 'live-measurement';
  }

  public select(id: string): void {
    if (this.selectedSourceId === id) return;
    this.selectedSourceId = id;
    this.deps.onSelectionChange();
  }

  public assignInternal(id: string): void {
    this.selectedSourceId = id;
  }

  public resetToActiveLive(): void {
    this.selectedSourceId = this.deps.getLiveSources()[0]?.id ?? 'live-measurement';
  }

  public ensureValid(): boolean {
    if (isLiveSourceId(this.selectedSourceId)) {
      return false;
    }
    const exists =
      this.deps.getStoredSources().some((s) => s.id === this.selectedSourceId) ||
      this.deps.getEqSources().some((s) => s.id === this.selectedSourceId) ||
      this.deps.getUnionSources().some((s) => s.id === this.selectedSourceId);
    if (!exists) {
      this.resetToActiveLive();
      return true;
    }
    return false;
  }

  public getActiveEq(): EqualizerSourceConfig | null {
    const eqSources = this.deps.getEqSources();
    return (
      eqSources.find((eq) => eq.id === this.selectedSourceId) ??
      eqSources.find((eq) => eq.visible) ??
      null
    );
  }
}
