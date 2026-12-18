// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Local Browser Session & Acoustic Library Persistence (`IndexedDB` v3) backed by `stagebus/state`.
 */

import { IdbRepository, type StoragePersistenceError } from 'stagebus/state';
import type { EqualizerSourceConfig } from '../domain/sources/eq-source.js';
import type { SerializedSourceData, SourceData } from '../domain/sources/source-data.js';
import { deserializeSourceData, serializeSourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { SplHistoryCheckpoint } from '../dsp/spl-history.js';

/** Persisted microphone calibration curve record stored in IndexedDB. */
export interface StoredCalibrationFile {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly pointCount: number;
  readonly createdAt: string;
}

/** IndexedDB database name for WebSoundMeter session and library persistence. */
export const DB_NAME = 'web-sound-meter-db';
/** Current IndexedDB schema version for `DB_NAME`. */
export const DB_VERSION = 3;
/** Object store name for captured and imported frequency-domain traces. */
export const STORE_TRACES = 'stored-traces';
/** Object store name for Virtual EQ source configurations. */
export const STORE_EQ_SOURCES = 'eq-sources';
/** Object store name for Math Union source configurations. */
export const STORE_UNION_SOURCES = 'union-sources';
/** Object store name for uploaded microphone calibration files. */
export const STORE_CALIBRATIONS = 'calibration-curves';
/** Object store name for logged SPL show history checkpoints. */
export const STORE_SPL_SHOW_LOGS = 'spl-show-logs';

/** Tuple of all IndexedDB object store names managed by `session-storage.ts`. */
export const ALL_STORES = [
  STORE_TRACES,
  STORE_EQ_SOURCES,
  STORE_UNION_SOURCES,
  STORE_CALIBRATIONS,
  STORE_SPL_SHOW_LOGS,
] as const;

let storageErrorHandler: ((error: StoragePersistenceError) => void) | null = null;

/** Registers an optional callback invoked when IndexedDB persistence or quota errors occur. */
export function setStorageErrorHandler(
  handler: ((error: StoragePersistenceError) => void) | null,
): void {
  storageErrorHandler = handler;
}

const wsmIdbRepo = new IdbRepository({
  dbName: DB_NAME,
  dbVersion: DB_VERSION,
  storeNames: ALL_STORES,
  fallbackMode: 'noop',
  onError: (err) => {
    if (storageErrorHandler) {
      storageErrorHandler(err);
    } else if (err.isQuotaExceeded) {
      console.warn('[WebSoundMeter] IndexedDB storage quota exceeded:', err.message);
    }
  },
});

/** Serializes and persists a stored `SourceData` trace to IndexedDB. */
export async function saveStoredTraceToDb(source: SourceData): Promise<void> {
  await wsmIdbRepo.put(STORE_TRACES, serializeSourceData(source));
}

/** Deletes a stored trace record by ID from IndexedDB. */
export async function deleteStoredTraceFromDb(id: string): Promise<void> {
  await wsmIdbRepo.delete(STORE_TRACES, id);
}

/** Loads and deserializes all stored `SourceData` traces from IndexedDB. */
export async function loadAllStoredTracesFromDb(): Promise<SourceData[]> {
  const records = await wsmIdbRepo.getAll<SerializedSourceData>(STORE_TRACES);
  return records.map(deserializeSourceData);
}

/** Persists a Virtual EQ source configuration to IndexedDB. */
export async function saveEqSourceToDb(eq: EqualizerSourceConfig): Promise<void> {
  await wsmIdbRepo.put(STORE_EQ_SOURCES, eq);
}

/** Deletes a Virtual EQ source configuration by ID from IndexedDB. */
export async function deleteEqSourceFromDb(id: string): Promise<void> {
  await wsmIdbRepo.delete(STORE_EQ_SOURCES, id);
}

/** Loads all persisted Virtual EQ source configurations from IndexedDB. */
export async function loadAllEqSourcesFromDb(): Promise<EqualizerSourceConfig[]> {
  return wsmIdbRepo.getAll<EqualizerSourceConfig>(STORE_EQ_SOURCES);
}

/** Persists a Math Union source configuration to IndexedDB. */
export async function saveUnionSourceToDb(union: UnionSourceConfig): Promise<void> {
  await wsmIdbRepo.put(STORE_UNION_SOURCES, union);
}

/** Deletes a Math Union source configuration by ID from IndexedDB. */
export async function deleteUnionSourceFromDb(id: string): Promise<void> {
  await wsmIdbRepo.delete(STORE_UNION_SOURCES, id);
}

/** Loads all persisted Math Union source configurations from IndexedDB. */
export async function loadAllUnionSourcesFromDb(): Promise<UnionSourceConfig[]> {
  return wsmIdbRepo.getAll<UnionSourceConfig>(STORE_UNION_SOURCES);
}

/** Persists a microphone calibration file record to IndexedDB. */
export async function saveCalibrationFileToDb(calibration: StoredCalibrationFile): Promise<void> {
  await wsmIdbRepo.put(STORE_CALIBRATIONS, calibration);
}

/** Deletes a microphone calibration file record by ID from IndexedDB. */
export async function deleteCalibrationFileFromDb(id: string): Promise<void> {
  await wsmIdbRepo.delete(STORE_CALIBRATIONS, id);
}

/** Loads all persisted microphone calibration file records from IndexedDB. */
export async function loadAllCalibrationFilesFromDb(): Promise<StoredCalibrationFile[]> {
  return wsmIdbRepo.getAll<StoredCalibrationFile>(STORE_CALIBRATIONS);
}

/** Persists a batch of SPL show history checkpoints to IndexedDB. */
export async function saveSplShowCheckpointsToDb(
  checkpoints: readonly SplHistoryCheckpoint[],
): Promise<void> {
  await wsmIdbRepo.putMany(STORE_SPL_SHOW_LOGS, checkpoints);
}

/** Loads all persisted SPL show history checkpoints from IndexedDB. */
export async function loadAllSplShowCheckpointsFromDb(): Promise<SplHistoryCheckpoint[]> {
  return wsmIdbRepo.getAll<SplHistoryCheckpoint>(STORE_SPL_SHOW_LOGS);
}

/** Clears all SPL show history checkpoints from IndexedDB. */
export async function clearSplShowCheckpointsFromDb(): Promise<void> {
  await wsmIdbRepo.clear(STORE_SPL_SHOW_LOGS);
}
