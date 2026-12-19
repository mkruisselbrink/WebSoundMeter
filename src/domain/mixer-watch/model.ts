// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure domain types, defaults, and sanitization helpers for Mixer Input Watch configurations.
 */

/** Maximum number of simultaneously enabled mixer watch channels. */
export const MAX_MIXER_WATCH_CHANNELS = 32;
const MAX_MIXER_HARDWARE_CHANNELS = 64;

/** Mixer channel tap point for feedback culprit analysis. */
export type MixerTapMode = 'pre-fader' | 'post-fader';
/** Audio interface selection mode for Mixer Watch input capture. */
export type MixerDeviceMode = 'follow-main' | 'separate-device';
/** Detection sensitivity profile for Mixer Watch feedback tracking. */
export type MixerWatchSensitivityMode = 'foh-normal' | 'monitor-sensitive';

/** Configuration for a single watched physical mixer input channel. */
export interface MixerWatchChannelConfig {
  readonly channelIndex: number;
  readonly name: string;
  readonly enabled: boolean;
}

/** Tap mode, mix bus reference, and channel list for a mixer patch. */
export interface MixerPatchData {
  readonly tapMode: MixerTapMode;
  /** -2 = Follow Global Ref (when sharing main device), -1 = None, 0..63 = Physical Ch on mixer device */
  readonly mixBusChannel: number;
  readonly channels: readonly MixerWatchChannelConfig[];
}

/** Named mixer patch preset with optional hardware device affinity metadata. */
export interface MixerPatchProfile extends MixerPatchData {
  readonly id: string;
  readonly name: string;
  readonly lastDeviceId?: string;
  readonly lastDeviceLabel?: string;
  readonly updatedAt: string;
}

/** Active Mixer Watch configuration stored in the workspace session snapshot. */
export interface MixerWatchSessionConfig {
  readonly enabled: boolean;
  readonly deviceMode: MixerDeviceMode;
  readonly separateDeviceId: string;
  readonly separateDeviceLabel: string;
  readonly activeProfileId: string | null;
  readonly sensitivity: MixerWatchSensitivityMode;
  readonly patch: MixerPatchData;
}

/** Persisted library of mixer patch profiles and device-to-profile mappings. */
export interface MixerPatchLibraryState {
  readonly version: 1;
  readonly profiles: readonly MixerPatchProfile[];
  /** Maps `'id:<deviceId>'` and `'label:<normalizedLabel>'` to `MixerPatchProfile.id` */
  readonly deviceAffinity: Readonly<Record<string, string>>;
}

const DEFAULT_STAGE_LABELS: Readonly<Record<number, string>> = {
  0: 'Lead Vox',
  1: 'Stage Vox 2',
  2: 'Acoustic Gtr',
  3: 'Spare Mic',
};

/** Creates default mixer watch channel entries with the first four enabled. */
export function createDefaultMixerWatchChannels(count: number = 16): MixerWatchChannelConfig[] {
  const total = Math.max(4, Math.min(MAX_MIXER_HARDWARE_CHANNELS, count));
  return Array.from({ length: total }, (_, idx) => ({
    channelIndex: idx,
    name: DEFAULT_STAGE_LABELS[idx] ?? `Ch ${idx + 1}`,
    enabled: idx < 4,
  }));
}

/** Creates a default `MixerPatchData` preset with pre-fader tap and global ref bus. */
export function createDefaultMixerPatchData(channelCount: number = 16): MixerPatchData {
  return {
    tapMode: 'pre-fader',
    mixBusChannel: -2,
    channels: createDefaultMixerWatchChannels(channelCount),
  };
}

/** Creates a disabled default `MixerWatchSessionConfig`. */
export function createDefaultMixerWatchSessionConfig(): MixerWatchSessionConfig {
  return {
    enabled: false,
    deviceMode: 'follow-main',
    separateDeviceId: '',
    separateDeviceLabel: '',
    activeProfileId: null,
    sensitivity: 'foh-normal',
    patch: createDefaultMixerPatchData(16),
  };
}

/** Validates and normalizes persisted mixer channel entries, enforcing channel count caps. */
export function sanitizeMixerChannels(
  rawChannels: readonly Partial<MixerWatchChannelConfig>[] | undefined,
  minCount: number = 16,
): MixerWatchChannelConfig[] {
  const byIdx = new Map<number, MixerWatchChannelConfig>();
  let maxIdx = minCount - 1;

  if (Array.isArray(rawChannels)) {
    for (const item of rawChannels) {
      if (
        typeof item?.channelIndex !== 'number' ||
        !Number.isInteger(item.channelIndex) ||
        item.channelIndex < 0 ||
        item.channelIndex >= MAX_MIXER_HARDWARE_CHANNELS
      ) {
        continue;
      }
      if (item.channelIndex > maxIdx) {
        maxIdx = item.channelIndex;
      }
      const cleanName =
        typeof item.name === 'string' && item.name.trim().length > 0
          ? item.name.trim().slice(0, 32)
          : (DEFAULT_STAGE_LABELS[item.channelIndex] ?? `Ch ${item.channelIndex + 1}`);
      byIdx.set(item.channelIndex, {
        channelIndex: item.channelIndex,
        name: cleanName,
        enabled: Boolean(item.enabled),
      });
    }
  }

  let enabledSoFar = 0;
  const result: MixerWatchChannelConfig[] = [];
  for (let ch = 0; ch <= maxIdx; ch++) {
    const existing = byIdx.get(ch);
    let enabled = existing ? existing.enabled : false;
    if (enabled) {
      if (enabledSoFar >= MAX_MIXER_WATCH_CHANNELS) {
        enabled = false;
      } else {
        enabledSoFar++;
      }
    }
    result.push({
      channelIndex: ch,
      name: existing?.name ?? DEFAULT_STAGE_LABELS[ch] ?? `Ch ${ch + 1}`,
      enabled,
    });
  }
  return result;
}

/** Hydrates a partial persisted `MixerPatchData` object with safe defaults. */
export function hydrateMixerPatchData(
  raw: Partial<MixerPatchData> | undefined,
  minChannels: number = 16,
): MixerPatchData {
  if (!raw) {
    return createDefaultMixerPatchData(minChannels);
  }
  const tapMode: MixerTapMode = raw.tapMode === 'post-fader' ? 'post-fader' : 'pre-fader';
  const mixBusChannel =
    typeof raw.mixBusChannel === 'number' &&
    raw.mixBusChannel >= -2 &&
    raw.mixBusChannel < MAX_MIXER_HARDWARE_CHANNELS
      ? Math.trunc(raw.mixBusChannel)
      : -2;
  const channels = Array.isArray(raw.channels)
    ? sanitizeMixerChannels(raw.channels, minChannels)
    : createDefaultMixerWatchChannels(minChannels);
  return { tapMode, mixBusChannel, channels };
}

/** Hydrates a partial persisted `MixerWatchSessionConfig` object with safe defaults. */
export function hydrateMixerWatchSessionConfig(
  raw: Partial<MixerWatchSessionConfig> | undefined,
): MixerWatchSessionConfig {
  const defaults = createDefaultMixerWatchSessionConfig();
  if (!raw) {
    return defaults;
  }
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
    deviceMode: raw.deviceMode === 'separate-device' ? 'separate-device' : 'follow-main',
    separateDeviceId: typeof raw.separateDeviceId === 'string' ? raw.separateDeviceId : '',
    separateDeviceLabel: typeof raw.separateDeviceLabel === 'string' ? raw.separateDeviceLabel : '',
    activeProfileId:
      typeof raw.activeProfileId === 'string' && raw.activeProfileId.length > 0
        ? raw.activeProfileId
        : null,
    sensitivity: raw.sensitivity === 'monitor-sensitive' ? 'monitor-sensitive' : 'foh-normal',
    patch: hydrateMixerPatchData(raw.patch, 16),
  };
}

/** Collects unique physical channel indices required by the active Mixer Watch configuration. */
export function collectEnabledMixerPhysicalChannels(
  config: MixerWatchSessionConfig,
  globalRefChannel: number,
): number[] {
  if (!config.enabled) return [];
  const chs: number[] = [];
  for (const ch of config.patch.channels) {
    if (ch.enabled && ch.channelIndex >= 0 && !chs.includes(ch.channelIndex)) {
      chs.push(ch.channelIndex);
      if (chs.length >= MAX_MIXER_WATCH_CHANNELS) break;
    }
  }
  const busCh =
    config.patch.mixBusChannel === -2
      ? config.deviceMode === 'follow-main'
        ? globalRefChannel
        : -1
      : config.patch.mixBusChannel;
  if (busCh >= 0 && !chs.includes(busCh)) {
    chs.push(busCh);
  }
  return chs;
}

/** Normalizes a hardware audio device label for stable affinity matching across USB IDs. */
export function normalizeDeviceAffinityLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .replace(/\s+/g, ' ');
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
