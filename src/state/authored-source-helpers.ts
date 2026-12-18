// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure helper builders for captured traces, FRD imports, Math Unions, and
 * authored source visibility mutations in `SourceStore`.
 */

import { createId } from 'stagebus/utils';
import type { SourceData } from '../domain/sources/source-data.js';
import {
  DEFAULT_SOURCE_PALETTE,
  cloneSourceDataAsStored,
  importFrdAsStoredSource,
} from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { AuthoredSourcesState, SourcePersistenceAdapter } from './source-store-persistence.js';
import { updateInList } from './source-store-persistence.js';

/** Builds a captured stored trace from `allSources` or `fallbackLive`, or `null` if empty. */
export function buildCapturedStoredSource(
  allSources: readonly SourceData[],
  selectedSourceId: string,
  fallbackLive: SourceData | null,
  storedCount: number,
): SourceData | null {
  const candidate = !selectedSourceId.startsWith('stored-')
    ? allSources.find((s) => s.id === selectedSourceId)
    : undefined;
  const target = candidate ?? fallbackLive;
  if (!target) return null;

  const hasSignal = target.levels !== undefined || target.freqData.magnitude.some((v) => v !== 0);
  if (!hasSignal) return null;

  const captureNum = storedCount + 1;
  const baseName = target.name.replace(/\s+#\d+$/, '');
  const capturedName =
    baseName === target.name
      ? `${target.name} #${captureNum}`
      : `${target.name} (Cap #${captureNum})`;

  const paletteIdx = captureNum % DEFAULT_SOURCE_PALETTE.length;
  return cloneSourceDataAsStored(target, capturedName, DEFAULT_SOURCE_PALETTE[paletteIdx]);
}

/** Builds a stored trace from imported `.frd`/`.cal`/`.csv` text. */
export function buildImportedFrdSource(
  frdText: string,
  fileName: string | undefined,
  storedCount: number,
  live: SourceData | null,
): SourceData {
  const cleanName = fileName
    ? fileName.replace(/\.(frd|cal|txt|csv)$/i, '')
    : `Imported .FRD #${storedCount + 1}`;
  const paletteIdx = (storedCount + 1) % DEFAULT_SOURCE_PALETTE.length;
  return importFrdAsStoredSource(frdText, {
    name: cleanName,
    color: DEFAULT_SOURCE_PALETTE[paletteIdx],
    sampleRate: live?.sampleRate ?? 48000,
    binCount: live?.freqData.length ?? 2049,
  });
}

/** Creates a new Math Union configuration seeded with available live/stored sources. */
export function createUnionSourceConfig(
  liveSources: readonly SourceData[],
  storedSources: readonly SourceData[],
  unionCount: number,
): UnionSourceConfig {
  const liveIds = liveSources.map((s) => s.id);
  const allIds = [
    ...(liveIds.length > 0 ? liveIds : ['live-measurement']),
    ...storedSources.map((s) => s.id),
  ];
  return {
    id: createId('union'),
    name: `Math Union #${unionCount + 1}`,
    color: '#f59e0b',
    visible: true,
    operation: 'vector-avg',
    sourceIds: [allIds[0], allIds[1] ?? allIds[0]],
    createdAt: new Date().toISOString(),
  };
}

/** Updates visibility for stored, EQ, or union sources in `state` and persists the change. */
export function toggleAuthoredVisibility(
  state: AuthoredSourcesState,
  id: string,
  visible: boolean,
  persistence: SourcePersistenceAdapter,
): AuthoredSourcesState {
  if (id.startsWith('stored-')) {
    return {
      ...state,
      storedSources: updateInList(
        state.storedSources,
        id,
        (item) => ({ ...item, visible }),
        persistence.save,
      ),
    };
  }
  if (id.startsWith('eq-')) {
    return {
      ...state,
      eqSources: updateInList(
        state.eqSources,
        id,
        (item) => ({ ...item, visible }),
        persistence.saveEq,
      ),
    };
  }
  if (id.startsWith('union-')) {
    return {
      ...state,
      unionSources: updateInList(
        state.unionSources,
        id,
        (item) => ({ ...item, visible }),
        persistence.saveUnion,
      ),
    };
  }
  return state;
}
