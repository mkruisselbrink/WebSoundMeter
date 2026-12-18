// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Narrow structural controller interfaces consumed by feature components so `src/features/**`
 * never imports `src/app/**`.
 */

import type { SubscribableSource } from 'stagebus/ui/controllers';
import type { AudioEngine } from '../audio/audio-engine.js';
import type { AudioDeviceOption } from '../audio/hardware-audio-router.js';
import type {
  MixerDeviceMode,
  MixerPatchData,
  MixerPatchLibraryState,
  MixerWatchSessionConfig,
} from '../domain/mixer-watch/model.js';
import type { InputSourceMode, LayoutPreset, WorkspaceMode } from '../domain/workspace/types.js';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import type { LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';
import type { SignalGeneratorConfig } from '../dsp/signal-generator.js';
import type { SplAlertThresholds, SplHistoryWindowSec } from '../dsp/spl-history-types.js';
import type { MeterIntegrationTime, WeightingCurve } from '../dsp/weighting-meters.js';
import type { CalibrationManager } from '../persistence/calibration-manager.js';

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

/** Structural audio session controller contract required by feature UI components. */
export interface AudioSessionTarget extends SubscribableSource {
  readonly engine: AudioEngine | null;
  readonly calibrationMgr: CalibrationManager;
  readonly audioDevices: readonly AudioDeviceOption[];
  readonly selectedDeviceId: string;
  readonly selectedDeviceLabel: string;
  readonly availableChannels: number;
  readonly availableOutputChannels: number;
  readonly globalReferenceChannel: number;
  readonly generatorOutputChannel: number;
  readonly genConfig: SignalGeneratorConfig;
  readonly isPaused: boolean;
  readonly isHardwareDisconnected: boolean;
  readonly autoReleaseMinutes: number;
  readonly wakeLockActive: boolean;
  readonly mixerChannelLevelsDbFs: Readonly<Record<number, number>>;
  persistState(urlMode: 'push' | 'replace' | 'none'): void;
  selectInputSource(mode: InputSourceMode, deviceId: string): Promise<void>;
  setGlobalReferenceChannel(refCh: number): void;
  setGeneratorOutputChannel(outCh: number): void;
  updateGenerator(partial: Partial<SignalGeneratorConfig>): void;
  togglePause(): Promise<void>;
  disconnectHardware(reason?: 'manual' | 'auto-idle'): void;
  setAutoReleaseMinutes(minutes: number): void;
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
  updateMeasurementConfig(partial: Partial<MeasurementPipelineConfig>, slotId?: string): void;
  findAndApplyDelay(slotId?: string): void;
  resetAveraging(slotId?: string, showNotice?: boolean): void;
  selectCalibration(slotId: string, calId: string | null): void;
  deleteCalibration(slotId: string, calId: string): void;
  uploadCalibrationFile(slotId: string, file: File): void;
  resetShowLog(): void;
  exportSplCsv(): void;
  setSplHistoryWindow(windowSec: SplHistoryWindowSec): void;
  getEffectiveMixerDeviceIdentity(): { readonly deviceId: string; readonly deviceLabel: string };
}
