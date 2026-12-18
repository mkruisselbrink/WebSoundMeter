// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure state-transition helpers for Virtual EQ sources inside `SourceStore`.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { createId } from 'stagebus/utils';
import { synthesizeRoomMatchEqBands } from '../domain/sources/auto-eq-matcher.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import {
  applyPatchToEqConfig,
  createDefaultEqBands,
  createDefaultEqDspConfig,
  syncEqConfigWithBands,
} from '../domain/sources/eq-source.js';
import type { SourceData } from '../domain/sources/source-data.js';
import { updateInList } from './source-store-persistence.js';

/** Creates a newly authored Virtual EQ source targeted at `targetSourceId`. */
export function createVirtualEqConfig(
  eqCount: number,
  targetSourceId: string,
): EqualizerSourceConfig {
  const id = createId('eq');
  const bands = createDefaultEqBands();
  return {
    id,
    name: `Virtual EQ #${eqCount + 1}`,
    color: '#10b981',
    visible: true,
    bands,
    dsp: createDefaultEqDspConfig(bands),
    targetSourceId,
    createdAt: new Date().toISOString(),
  };
}

/** Synthesizes room-matching EQ bands against the target source for `eqId`. */
export function autoFlattenEqInList(
  eqSources: readonly EqualizerSourceConfig[],
  eqId: string,
  allSources: readonly SourceData[],
  saveEq?: (eq: EqualizerSourceConfig) => void | Promise<void>,
): EqualizerSourceConfig[] {
  return updateInList(
    eqSources,
    eqId,
    (eq) => {
      const target = eq.targetSourceId
        ? (allSources.find((src) => src.id === eq.targetSourceId) ?? null)
        : null;
      return syncEqConfigWithBands(eq, synthesizeRoomMatchEqBands(target));
    },
    saveEq,
  );
}

/** Applies a DSP patch (`delayMs`, `gainDb`, `polarity`, `bands`, etc.) to `eqId`. */
export function applyDspPatchToEqList(
  eqSources: readonly EqualizerSourceConfig[],
  eqId: string,
  patch: SourceDspPatch,
  saveEq?: (eq: EqualizerSourceConfig) => void | Promise<void>,
): EqualizerSourceConfig[] {
  return updateInList(eqSources, eqId, (eq) => applyPatchToEqConfig(eq, patch), saveEq);
}

/** Updates a single parametric EQ band in `eqId`. */
export function updateBandInEqList(
  eqSources: readonly EqualizerSourceConfig[],
  eqId: string,
  bandIdx: number,
  partial: Partial<BiquadSpec>,
  saveEq?: (eq: EqualizerSourceConfig) => void | Promise<void>,
): EqualizerSourceConfig[] {
  return updateInList(
    eqSources,
    eqId,
    (eq) =>
      syncEqConfigWithBands(
        eq,
        eq.bands.map((b, i) => (i === bandIdx ? { ...b, ...partial } : b)),
      ),
    saveEq,
  );
}

/** Applies an interactive canvas drag update to one band of `activeEqId`. */
export function dragBandInEqList(
  eqSources: readonly EqualizerSourceConfig[],
  activeEqId: string,
  bandIndex: number,
  frequency: number,
  gainDb: number,
  q: number | undefined,
  onUpdated: (updated: EqualizerSourceConfig) => void,
): EqualizerSourceConfig[] {
  return eqSources.map((eq) => {
    if (eq.id !== activeEqId) return eq;
    const bands = eq.bands.map((b, i) =>
      i === bandIndex ? { ...b, frequency, gainDb, ...(q !== undefined ? { q } : {}) } : b,
    );
    const updated = syncEqConfigWithBands(eq, bands);
    onUpdated(updated);
    return updated;
  });
}
