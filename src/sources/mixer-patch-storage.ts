// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Mixer Input Watch Configuration & Named Patch Profile Persistence (`src/sources/mixer-patch-storage.ts`).
 *
 * Supports both:
 *  1. Manual named patch presets (e.g. "X32 — Band A", "SQ-5 — Sunday Lavs") selectable anytime.
 *  2. Automatic hardware device affinity (matching both `deviceId` and normalized `deviceLabel`
 *     so browser UUID rotation never loses a console's channel names).
 */

import { type StorageLike, readStorageJson, writeStorageJson } from 'stagebus/state';
import { createId } from 'stagebus/utils';
import {
  MAX_MIXER_HARDWARE_CHANNELS,
  MAX_MIXER_WATCH_CHANNELS,
  type MixerDeviceMode,
  type MixerPatchData,
  type MixerPatchLibraryState,
  type MixerPatchProfile,
  type MixerTapMode,
  type MixerWatchChannelConfig,
  type MixerWatchSensitivityMode,
  type MixerWatchSessionConfig,
  collectEnabledMixerPhysicalChannels,
  createDefaultMixerPatchData,
  createDefaultMixerWatchChannels,
  createDefaultMixerWatchSessionConfig,
  hydrateMixerPatchData,
  hydrateMixerWatchSessionConfig,
  sanitizeMixerChannels,
} from '../domain/mixer-watch/model.js';

export {
  MAX_MIXER_HARDWARE_CHANNELS,
  MAX_MIXER_WATCH_CHANNELS,
  collectEnabledMixerPhysicalChannels,
  createDefaultMixerPatchData,
  createDefaultMixerWatchChannels,
  createDefaultMixerWatchSessionConfig,
  hydrateMixerPatchData,
  hydrateMixerWatchSessionConfig,
  sanitizeMixerChannels,
  type MixerDeviceMode,
  type MixerPatchData,
  type MixerPatchLibraryState,
  type MixerPatchProfile,
  type MixerTapMode,
  type MixerWatchChannelConfig,
  type MixerWatchSensitivityMode,
  type MixerWatchSessionConfig,
};

/** `localStorage` key for persisting saved mixer patch profiles and device affinities. */
export const MIXER_PATCH_STORAGE_KEY = 'web-sound-meter:mixer-patches:v1';

/** Normalizes a hardware audio device label for stable affinity matching across USB IDs. */
export function normalizeDeviceAffinityLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .replace(/\s+/g, ' ');
}

/** Loads and validates saved mixer patch profiles and device affinities from storage. */
export function loadMixerPatchLibrary(
  storage?: Pick<StorageLike, 'getItem'> | null,
): MixerPatchLibraryState {
  const parsed = readStorageJson<Partial<MixerPatchLibraryState>>(MIXER_PATCH_STORAGE_KEY, storage);
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.profiles)) {
    return { version: 1, profiles: [], deviceAffinity: {} };
  }
  const profiles: MixerPatchProfile[] = parsed.profiles
    .filter((p): p is MixerPatchProfile => Boolean(p && typeof p.id === 'string' && p.name))
    .map((p) => ({
      ...hydrateMixerPatchData(p, Math.max(16, p.channels?.length ?? 16)),
      id: p.id,
      name: String(p.name).trim().slice(0, 48) || 'Saved Patch',
      ...(p.lastDeviceId ? { lastDeviceId: String(p.lastDeviceId) } : {}),
      ...(p.lastDeviceLabel ? { lastDeviceLabel: String(p.lastDeviceLabel) } : {}),
      updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : '',
    }));

  const validIds = new Set(profiles.map((p) => p.id));
  const deviceAffinity: Record<string, string> = {};
  if (parsed.deviceAffinity && typeof parsed.deviceAffinity === 'object') {
    for (const [k, v] of Object.entries(parsed.deviceAffinity)) {
      if (typeof v === 'string' && validIds.has(v)) {
        deviceAffinity[k] = v;
      }
    }
  }
  return { version: 1, profiles, deviceAffinity };
}

/** Persists the mixer patch library state to storage. */
export function saveMixerPatchLibrary(
  library: MixerPatchLibraryState,
  storage?: Pick<StorageLike, 'setItem'> | null,
): void {
  writeStorageJson(MIXER_PATCH_STORAGE_KEY, library, storage);
}

/** Looks up a saved mixer patch profile matching a hardware `deviceId` or normalized label. */
export function findAffinityProfileForDevice(
  library: MixerPatchLibraryState,
  deviceId: string,
  deviceLabel: string,
): MixerPatchProfile | null {
  if (deviceId) {
    const byId = library.deviceAffinity[`id:${deviceId}`];
    if (byId) {
      const found = library.profiles.find((p) => p.id === byId);
      if (found) return found;
    }
  }
  const normLabel = normalizeDeviceAffinityLabel(deviceLabel);
  if (normLabel) {
    const byLabel = library.deviceAffinity[`label:${normLabel}`];
    if (byLabel) {
      const found = library.profiles.find((p) => p.id === byLabel);
      if (found) return found;
    }
  }
  return null;
}

/** Associates a saved mixer patch profile with a hardware device ID and normalized label. */
export function bindProfileToDevice(
  library: MixerPatchLibraryState,
  profileId: string,
  deviceId: string,
  deviceLabel: string,
): MixerPatchLibraryState {
  if (!library.profiles.some((p) => p.id === profileId)) {
    return library;
  }
  const nextAffinity: Record<string, string> = { ...library.deviceAffinity };
  if (deviceId) {
    nextAffinity[`id:${deviceId}`] = profileId;
  }
  const normLabel = normalizeDeviceAffinityLabel(deviceLabel);
  if (normLabel) {
    nextAffinity[`label:${normLabel}`] = profileId;
  }
  const profiles = library.profiles.map((p) =>
    p.id === profileId
      ? {
          ...p,
          ...(deviceId ? { lastDeviceId: deviceId } : {}),
          ...(deviceLabel ? { lastDeviceLabel: deviceLabel } : {}),
        }
      : p,
  );
  return { version: 1, profiles, deviceAffinity: nextAffinity };
}

/** Creates or updates a named mixer patch profile and optionally binds it to a device. */
export function upsertMixerPatchProfile(
  library: MixerPatchLibraryState,
  params: {
    readonly id?: string;
    readonly name: string;
    readonly patch: MixerPatchData;
    readonly deviceId?: string;
    readonly deviceLabel?: string;
  },
): { readonly library: MixerPatchLibraryState; readonly profile: MixerPatchProfile } {
  const id = params.id ?? createId('patch');
  const cleanName = params.name.trim().slice(0, 48) || 'Mixer Patch';
  const cleanPatch = hydrateMixerPatchData(
    params.patch,
    Math.max(16, params.patch.channels.length),
  );
  const profile: MixerPatchProfile = {
    id,
    name: cleanName,
    ...cleanPatch,
    ...(params.deviceId ? { lastDeviceId: params.deviceId } : {}),
    ...(params.deviceLabel ? { lastDeviceLabel: params.deviceLabel } : {}),
    updatedAt: new Date().toISOString(),
  };

  const exists = library.profiles.some((p) => p.id === id);
  const nextProfiles = exists
    ? library.profiles.map((p) => (p.id === id ? profile : p))
    : [...library.profiles, profile];

  let nextLib: MixerPatchLibraryState = {
    version: 1,
    profiles: nextProfiles,
    deviceAffinity: library.deviceAffinity,
  };
  if (params.deviceId || params.deviceLabel) {
    nextLib = bindProfileToDevice(nextLib, id, params.deviceId ?? '', params.deviceLabel ?? '');
  }
  return { library: nextLib, profile };
}

/** Removes a mixer patch profile and any device affinity entries pointing to it. */
export function deleteMixerPatchProfile(
  library: MixerPatchLibraryState,
  profileId: string,
): MixerPatchLibraryState {
  const profiles = library.profiles.filter((p) => p.id !== profileId);
  const deviceAffinity: Record<string, string> = {};
  for (const [k, v] of Object.entries(library.deviceAffinity)) {
    if (v !== profileId) {
      deviceAffinity[k] = v;
    }
  }
  return { version: 1, profiles, deviceAffinity };
}
