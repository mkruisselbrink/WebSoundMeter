// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped structural controller contracts consumed by feature components so
 * `src/features/**` never imports `src/app/**`, `src/state/**`, `src/audio/**`, or
 * `src/persistence/**`.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import type { SubscribableSource } from 'stagebus/ui/controllers';
import type { DetectedFeedbackTrack } from '../domain/feedback/types.js';
import type { MeasurementPipelineConfig } from '../domain/measurement/measurement-config.js';
import type {
  MixerDeviceMode,
  MixerPatchData,
  MixerPatchLibraryState,
  MixerWatchSessionConfig,
} from '../domain/mixer-watch/model.js';
import type { EqualizerSourceConfig, SourceDspPatch } from '../domain/sources/eq-source.js';
import type {
  LiveMeasurementSlotConfig,
  SourceChangeKind,
  StoredCalibrationFile,
} from '../domain/sources/live-slot.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../domain/sources/union-source.js';
import type { MeterIntegrationTime, WeightingCurve } from '../domain/spl/metering-types.js';
import type { SplAlertThresholds, SplHistoryWindowSec } from '../domain/spl/spl-history-types.js';
import type {
  AudioDeviceOption,
  InputSourceMode,
  LayoutPreset,
  WorkspaceMode,
} from '../domain/workspace/types.js';
import type { SignalGeneratorConfig } from '../dsp/signal-generator.js';

export type { SourceChangeKind };

/** Structural workspace layout state contract required by feature UI components. */
export interface WorkspaceLayoutTarget extends SubscribableSource {
  readonly workspaceMode: WorkspaceMode;
  readonly layoutPreset: LayoutPreset;
  readonly audioInputMode: InputSourceMode;
  readonly splWeighting: WeightingCurve;
  readonly splTime: MeterIntegrationTime;
  readonly splAlertThresholds: SplAlertThresholds;
  readonly tuningAdvancedOpen: boolean;
  setSplWeighting(curve: WeightingCurve): void;
  setSplTime(time: MeterIntegrationTime): void;
  updateSplThresholds(partial: Partial<SplAlertThresholds>): void;
  setTuningAdvancedOpen(open: boolean): void;
}

/** Structural Mixer Input Watch controller contract required by feature UI components. */
export interface MixerWatchTarget extends SubscribableSource {
  readonly modalOpen: boolean;
  readonly config: MixerWatchSessionConfig;
  readonly library: MixerPatchLibraryState;
  readonly enabledChannelCount: number;
  readonly draftPresetName: string;
  openModal(): void;
  closeModal(): void;
  setDraftPresetName(name: string): void;
  saveNewPreset(
    name: string,
    identity: { readonly deviceId: string; readonly deviceLabel: string },
  ): unknown;
  updateActivePreset(identity: {
    readonly deviceId: string;
    readonly deviceLabel: string;
  }): unknown;
  deleteActivePreset(): void;
  selectPreset(
    profileId: string | null,
    identity: { readonly deviceId: string; readonly deviceLabel: string },
  ): void;
  selectMixerDevice(mode: MixerDeviceMode, deviceId: string, deviceLabel: string): void;
  updateConfig(partial: Partial<MixerWatchSessionConfig>): void;
  updatePatch(partial: Partial<MixerPatchData>): void;
}

/** Role-scoped contract for live measurement slot configuration and DSP measurement controls. */
export interface SlotSessionTarget extends SubscribableSource {
  readonly availableChannels: number;
  readonly globalReferenceChannel: number;
  readonly isHardwareDisconnected: boolean;
  getLiveSlots(): readonly LiveMeasurementSlotConfig[];
  getLiveSlot(slotId?: string): LiveMeasurementSlotConfig | null;
  addLiveSlot(): void;
  removeLiveSlot(slotId: string): void;
  toggleSourceVisibility(id: string, visible: boolean): void;
  updateLiveSlotMeta(
    slotId: string,
    partial: Partial<
      Pick<
        LiveMeasurementSlotConfig,
        'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel'
      >
    >,
  ): void;
  updateMeasurementConfig(partial: Partial<MeasurementPipelineConfig>, slotId: string): void;
  findAndApplyDelay(slotId?: string): void;
  resetAveraging(slotId?: string, showNotice?: boolean): void;
  persistState(urlMode: 'push' | 'replace' | 'none'): void;
}

/** Role-scoped contract for microphone calibration library selection and upload. */
export interface CalibrationTarget extends SubscribableSource {
  getSavedCalibrations(): readonly StoredCalibrationFile[];
  selectCalibration(slotId: string, calId: string | null): void;
  deleteCalibration(slotId: string, calId: string): void;
  uploadCalibrationFile(slotId: string, file: File): void;
}

/** Role-scoped contract for internal signal generator controls. */
export interface GeneratorTarget extends SubscribableSource {
  readonly availableOutputChannels: number;
  readonly generatorOutputChannel: number;
  readonly genConfig: SignalGeneratorConfig;
  setGeneratorOutputChannel(outCh: number): void;
  updateGenerator(partial: Partial<SignalGeneratorConfig>): void;
}

/** Role-scoped contract for Live Show SPL compliance logging, CSV export, and wake lock status. */
export interface SplSessionTarget extends SubscribableSource {
  readonly isHardwareDisconnected: boolean;
  readonly wakeLockActive: boolean;
  persistState(urlMode: 'push' | 'replace' | 'none'): void;
  resetShowLog(): void;
  exportSplCsv(): void;
  setSplHistoryWindow(windowSec: SplHistoryWindowSec): void;
}

/** Role-scoped contract for hardware audio device selection, reference routing, and pause/standby. */
export interface HardwareRoutingTarget extends SubscribableSource {
  readonly audioDevices: readonly AudioDeviceOption[];
  readonly selectedDeviceId: string;
  readonly selectedDeviceLabel: string;
  readonly availableChannels: number;
  readonly globalReferenceChannel: number;
  readonly isPaused: boolean;
  readonly isHardwareDisconnected: boolean;
  readonly autoReleaseMinutes: number;
  selectInputSource(mode: InputSourceMode, deviceId: string): Promise<void>;
  setGlobalReferenceChannel(refCh: number): void;
  togglePause(): Promise<void>;
  disconnectHardware(reason?: 'manual' | 'auto-idle'): void;
  setAutoReleaseMinutes(minutes: number): void;
}

/** Role-scoped contract for Mixer Watch hardware device metadata and live dBFS levels. */
export interface MixerWatchAudioTarget extends SubscribableSource {
  readonly audioDevices: readonly AudioDeviceOption[];
  readonly selectedDeviceId: string;
  readonly selectedDeviceLabel: string;
  readonly globalReferenceChannel: number;
  readonly mixerChannelLevelsDbFs: Readonly<Record<number, number>>;
  readonly mixerWatchAvailableChannels: number;
  readonly mixerWatchSampleRate: number;
  readonly mixerWatchStatusNotice: string;
  getEffectiveMixerDeviceIdentity(): { readonly deviceId: string; readonly deviceLabel: string };
}

/** Narrow source-store contract required by `<wsm-show-sidebar>`. */
export interface ShowSidebarSourcesTarget extends SubscribableSource<[SourceChangeKind]> {
  readonly selection: {
    readonly activeLiveId: string;
    select(id: string): void;
  };
  readonly live: {
    getAll(): readonly SourceData[];
    getFeedbackRingLog(): readonly DetectedFeedbackTrack[];
    clearFeedbackRingLog(): void;
  };
  readonly authored: {
    readonly eq: readonly EqualizerSourceConfig[];
    applyFeedbackNotch(track: DetectedFeedbackTrack): string;
  };
}

/** Narrow source-store contract required by `<wsm-mobile-show-deck>`. */
export interface MobileShowDeckSourcesTarget extends SubscribableSource<[SourceChangeKind]> {
  readonly liveRevision: number;
  getAllSources(): SourceData[];
  readonly selection: {
    readonly selectedId: string;
    readonly activeLiveId: string;
    select(id: string): void;
    getActiveEq(): EqualizerSourceConfig | null;
  };
  readonly live: {
    get(id?: string): SourceData | null;
    getAll(): readonly SourceData[];
    getFeedbackRingLog(): readonly DetectedFeedbackTrack[];
    clearFeedbackRingLog(): void;
    getMixerOnlyFeedbackTracks(): readonly DetectedFeedbackTrack[];
  };
  readonly authored: {
    readonly eq: readonly EqualizerSourceConfig[];
    applyFeedbackNotch(track: DetectedFeedbackTrack): string;
    dragActiveEqBand(bandIndex: number, frequency: number, gainDb: number, q?: number): void;
    endEqDrag(): void;
  };
}

/** Narrow source-store contract required by `<wsm-tuning-sidebar>`. */
export interface TuningSidebarSourcesTarget extends SubscribableSource<[SourceChangeKind]> {
  getAllSources(): SourceData[];
  captureCurrentTrace(): SourceData | null;
  autoFlattenRoomModesWithEq(eqId: string): void;
  readonly selection: {
    readonly selectedId: string;
    readonly activeLiveId: string;
    select(id: string): void;
  };
  readonly live: {
    get(id?: string): SourceData | null;
    getFeedbackRingLog(): readonly DetectedFeedbackTrack[];
    clearFeedbackRingLog(): void;
  };
  readonly authored: {
    readonly stored: readonly SourceData[];
    readonly eq: readonly EqualizerSourceConfig[];
    readonly union: readonly UnionSourceConfig[];
    addEq(): EqualizerSourceConfig;
    addUnion(): UnionSourceConfig;
    importFrd(frdText: string, fileName?: string): SourceData;
    deleteStored(id: string): void;
    updateStored(
      id: string,
      partial: Partial<Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs'>>,
      txKey?: string,
    ): void;
    deleteEq(id: string): void;
    renameEq(eqId: string, name: string): void;
    setEqTarget(eqId: string, targetSourceId: string | null): void;
    updateEqBand(eqId: string, bandIdx: number, partial: Partial<BiquadSpec>, txKey?: string): void;
    updateEqDsp(eqId: string, patch: SourceDspPatch, txKey?: string): void;
    deleteUnion(id: string): void;
    updateUnion(
      unionId: string,
      partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
    ): void;
    applyFeedbackNotch(track: DetectedFeedbackTrack): string;
  };
}

/** Narrow source-store contract required by `<wsm-topbar>`. */
export interface TopbarSourcesTarget extends SubscribableSource<[SourceChangeKind]> {
  readonly liveRevision: number;
  readonly selection: {
    readonly activeLiveId: string;
  };
  readonly live: {
    get(id?: string): SourceData | null;
    getAll(): readonly SourceData[];
  };
  readonly authored: {
    readonly canUndo: boolean;
    readonly canRedo: boolean;
    undo(): boolean;
    redo(): boolean;
  };
}

/** Narrow source-store contract required by `<wsm-mixer-watch-modal>`. */
export interface MixerWatchSourcesTarget extends SubscribableSource<[SourceChangeKind]> {
  readonly liveRevision: number;
}

/** Builds a value-based signature of live slot configurations so selectors detect mutations reliably. */
export function buildLiveSlotsSnapshotKey(slots: readonly LiveMeasurementSlotConfig[]): string {
  return slots
    .map((slot) =>
      [
        slot.id,
        slot.name,
        slot.color,
        slot.visible ? '1' : '0',
        slot.simulatorPreset,
        slot.measurementChannel,
        slot.referenceChannel,
        slot.activeCalibrationId ?? '',
        slot.config.sampleRate,
        slot.config.fftSize,
        slot.config.windowType,
        slot.config.averagingType,
        slot.config.fifoDepth,
        slot.config.lpfCutoffHz,
        slot.config.coherenceDepth,
        slot.config.estimator,
        slot.config.octaveSmoothing,
        slot.config.delayMs,
        slot.config.gainDb,
        slot.config.invertPolarity ? '1' : '0',
        slot.config.inputFilter,
        slot.config.splOffsetDb,
        slot.config.calibrationEnabled ? '1' : '0',
        slot.config.feedbackMode ?? '',
        slot.config.feedbackRefMode ?? '',
      ].join(':'),
    )
    .join('|');
}
