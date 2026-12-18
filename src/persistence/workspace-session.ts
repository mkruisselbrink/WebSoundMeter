// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Workspace session snapshot serialization and hydration (`localStorage`).
 */

import { type StorageLike, readStorageJson, writeStorageJson } from 'stagebus/state';
import { createDefaultLiveSlot } from '../domain/sources/live-slot.js';
import {
  type MixerWatchSessionConfig,
  createDefaultMixerWatchSessionConfig,
  hydrateMixerWatchSessionConfig,
} from '../domain/mixer-watch/model.js';
import {
  DEFAULT_URL_VIEW_STATE,
  type InputSourceMode,
  type LayoutPreset,
  type PlotType,
  type WorkspaceMode,
} from '../domain/workspace/types.js';
import {
  DEFAULT_MEASUREMENT_CONFIG,
  type MeasurementPipelineConfig,
} from '../dsp/analyzer-pipeline.js';
import type { LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';
import { DEFAULT_GENERATOR_CONFIG, type SignalGeneratorConfig } from '../dsp/signal-generator.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../dsp/spl-history-types.js';
import type { SimulatorPresetId } from '../dsp/synthetic-rig.js';
import type { MeterIntegrationTime, WeightingCurve } from '../dsp/weighting-meters.js';

/** `localStorage` key for persisting the active workspace configuration snapshot. */
export const WORKSPACE_SESSION_STORAGE_KEY = 'web-sound-meter:workspace:v1';

/** Default idle duration in minutes before releasing paused OS microphone capture. */
export const DEFAULT_AUTO_RELEASE_MINUTES = 5;

/** Persisted audio hardware device selection, reference channel, and auto-release settings. */
export interface HardwareDeviceRoutingSnapshot {
  readonly selectedDeviceId: string;
  readonly selectedDeviceLabel: string;
  readonly globalReferenceChannel: number;
  readonly generatorOutputChannel: number;
  /** Idle minutes while Paused before automatically releasing OS mic capture (0 = never) */
  readonly autoReleaseMinutes?: number;
}

/** Persisted representation of a single live measurement slot configuration. */
export interface SerializedLiveSlot {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly visible: boolean;
  readonly simulatorPreset: SimulatorPresetId;
  readonly measurementChannel: number;
  readonly referenceChannel: number;
  readonly config: Partial<MeasurementPipelineConfig>;
  readonly activeCalibrationId: string | null;
}

/** Complete versioned workspace layout, DSP, routing, and Mixer Watch session state. */
export interface WorkspaceSessionSnapshot {
  readonly version: 1;
  readonly workspaceMode?: WorkspaceMode;
  readonly layoutPreset: LayoutPreset;
  readonly chartPlotTypes: PlotType[];
  readonly showChartPlotTypes?: PlotType[];
  readonly splAlertThresholds?: SplAlertThresholds;
  readonly audioInputMode: InputSourceMode;
  readonly simulatorPreset: SimulatorPresetId;
  readonly splWeighting: WeightingCurve;
  readonly splTime: MeterIntegrationTime;
  readonly selectedSourceId: string;
  readonly liveSlots: LiveMeasurementSlotConfig[];
  readonly genConfig: Pick<
    SignalGeneratorConfig,
    'enabled' | 'type' | 'levelDbFs' | 'sineFrequencyHz'
  >;
  readonly hardwareRouting: HardwareDeviceRoutingSnapshot;
  readonly mixerWatch?: MixerWatchSessionConfig;
}

function hydrateLiveSlot(
  raw: Partial<SerializedLiveSlot>,
  index: number,
): LiveMeasurementSlotConfig {
  const fallback = createDefaultLiveSlot(
    typeof raw.id === 'string' && raw.id.length > 0
      ? raw.id
      : index === 0
        ? 'live-measurement'
        : `live-${index + 1}`,
    index,
  );
  return {
    id: fallback.id,
    name: typeof raw.name === 'string' && raw.name.length > 0 ? raw.name : fallback.name,
    color: typeof raw.color === 'string' && raw.color.length > 0 ? raw.color : fallback.color,
    visible: typeof raw.visible === 'boolean' ? raw.visible : fallback.visible,
    simulatorPreset: raw.simulatorPreset ?? fallback.simulatorPreset,
    measurementChannel:
      typeof raw.measurementChannel === 'number'
        ? raw.measurementChannel
        : fallback.measurementChannel,
    referenceChannel:
      typeof raw.referenceChannel === 'number' ? raw.referenceChannel : fallback.referenceChannel,
    config: {
      ...DEFAULT_MEASUREMENT_CONFIG,
      ...(raw.config ?? {}),
    },
    activeCalibrationId:
      typeof raw.activeCalibrationId === 'string' ? raw.activeCalibrationId : null,
  };
}

/** Creates a default `WorkspaceSessionSnapshot` initialized from URL/engine defaults. */
export function createDefaultWorkspaceSession(): WorkspaceSessionSnapshot {
  return {
    version: 1,
    workspaceMode: 'tuning',
    layoutPreset: DEFAULT_URL_VIEW_STATE.layoutPreset,
    chartPlotTypes: [...DEFAULT_URL_VIEW_STATE.chartPlotTypes],
    showChartPlotTypes: ['rta', 'spl-history'],
    splAlertThresholds: { ...DEFAULT_SPL_ALERT_THRESHOLDS },
    audioInputMode: DEFAULT_URL_VIEW_STATE.audioInputMode,
    simulatorPreset: DEFAULT_URL_VIEW_STATE.simulatorPreset,
    splWeighting: DEFAULT_URL_VIEW_STATE.splWeighting,
    splTime: DEFAULT_URL_VIEW_STATE.splTime,
    selectedSourceId: DEFAULT_URL_VIEW_STATE.selectedSourceId,
    liveSlots: [createDefaultLiveSlot('live-measurement', 0)],
    genConfig: {
      enabled: DEFAULT_GENERATOR_CONFIG.enabled,
      type: DEFAULT_GENERATOR_CONFIG.type,
      levelDbFs: DEFAULT_GENERATOR_CONFIG.levelDbFs,
      sineFrequencyHz: DEFAULT_GENERATOR_CONFIG.sineFrequencyHz,
    },
    hardwareRouting: {
      selectedDeviceId: '',
      selectedDeviceLabel: '',
      globalReferenceChannel: 1,
      generatorOutputChannel: -1,
      autoReleaseMinutes: DEFAULT_AUTO_RELEASE_MINUTES,
    },
    mixerWatch: createDefaultMixerWatchSessionConfig(),
  };
}

/** Loads and hydrates the persisted `WorkspaceSessionSnapshot` from storage, falling back to defaults. */
export function loadWorkspaceSession(
  storage?: Pick<StorageLike, 'getItem'> | null,
): WorkspaceSessionSnapshot {
  const defaults = createDefaultWorkspaceSession();
  const parsed = readStorageJson<
    Partial<WorkspaceSessionSnapshot> & { liveSlots?: Partial<SerializedLiveSlot>[] }
  >(WORKSPACE_SESSION_STORAGE_KEY, storage);

  if (!parsed || parsed.version !== 1) {
    return defaults;
  }

  const hydratedSlots =
    Array.isArray(parsed.liveSlots) && parsed.liveSlots.length > 0
      ? parsed.liveSlots.map((s, idx) => hydrateLiveSlot(s, idx))
      : defaults.liveSlots;

  return {
    version: 1,
    workspaceMode: parsed.workspaceMode ?? defaults.workspaceMode,
    layoutPreset: parsed.layoutPreset ?? defaults.layoutPreset,
    chartPlotTypes:
      Array.isArray(parsed.chartPlotTypes) && parsed.chartPlotTypes.length > 0
        ? parsed.chartPlotTypes
        : defaults.chartPlotTypes,
    showChartPlotTypes:
      Array.isArray(parsed.showChartPlotTypes) && parsed.showChartPlotTypes.length > 0
        ? parsed.showChartPlotTypes
        : defaults.showChartPlotTypes,
    splAlertThresholds: {
      ...DEFAULT_SPL_ALERT_THRESHOLDS,
      ...(parsed.splAlertThresholds ?? {}),
    },
    audioInputMode: parsed.audioInputMode ?? defaults.audioInputMode,
    simulatorPreset: parsed.simulatorPreset ?? hydratedSlots[0].simulatorPreset,
    splWeighting: parsed.splWeighting ?? defaults.splWeighting,
    splTime: parsed.splTime ?? defaults.splTime,
    selectedSourceId: parsed.selectedSourceId ?? defaults.selectedSourceId,
    liveSlots: hydratedSlots,
    genConfig: {
      ...defaults.genConfig,
      ...(parsed.genConfig ?? {}),
    },
    hardwareRouting: {
      ...defaults.hardwareRouting,
      ...(parsed.hardwareRouting ?? {}),
    },
    mixerWatch: hydrateMixerWatchSessionConfig(parsed.mixerWatch),
  };
}

/** Persists the current `WorkspaceSessionSnapshot` to storage. */
export function saveWorkspaceSession(
  snapshot: WorkspaceSessionSnapshot,
  storage?: Pick<StorageLike, 'setItem'> | null,
): void {
  writeStorageJson(WORKSPACE_SESSION_STORAGE_KEY, snapshot, storage);
}
