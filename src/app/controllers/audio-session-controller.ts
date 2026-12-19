// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Audio session coordinator composing role-scoped controllers for live slots,
 * calibration, signal generator, SPL compliance, hardware routing, and Mixer Watch.
 */

import { AudioEngine } from '../../audio/audio-engine.js';
import type { MeasurementPipelineConfig } from '../../domain/measurement/measurement-config.js';
import type {
  LiveMeasurementSlotConfig,
  StoredCalibrationFile,
} from '../../domain/sources/live-slot.js';
import type { SplHistoryWindowSec } from '../../domain/spl/spl-history-types.js';
import type { AudioDeviceOption, InputSourceMode } from '../../domain/workspace/types.js';
import type { SignalGeneratorConfig } from '../../dsp/signal-generator.js';
import {
  loadAllSplShowCheckpointsFromDb,
  saveSplShowCheckpointsToDb,
} from '../../persistence/session-storage.js';
import type { WorkspaceSessionSnapshot } from '../../persistence/workspace-session.js';
import type {
  CalibrationTarget,
  GeneratorTarget,
  HardwareRoutingTarget,
  MixerWatchAudioTarget,
  SlotSessionTarget,
  SplSessionTarget,
} from '../../shared-ui/controller-contracts.js';
import type { SourceStore } from '../../state/source-store.js';
import { CalibrationSessionController } from './calibration-session-controller.js';
import { GeneratorSessionController } from './generator-session-controller.js';
import { HardwareRoutingController } from './hardware-routing-controller.js';
import { MixerWatchAudioController } from './mixer-watch-audio-controller.js';
import type { MixerDeviceIdentity, MixerWatchController } from './mixer-watch-controller.js';
import { SlotSessionController } from './slot-session-controller.js';
import { SplSessionController } from './spl-session-controller.js';
import type { WorkspaceLayoutController } from './workspace-layout-controller.js';

/**
 * Top-level audio session coordinator composing cohesive role-scoped controllers
 * and explicitly implementing all six role target contracts.
 */
export class AudioSessionController
  implements
    SlotSessionTarget,
    CalibrationTarget,
    GeneratorTarget,
    SplSessionTarget,
    HardwareRoutingTarget,
    MixerWatchAudioTarget
{
  public engine: AudioEngine | null = null;
  public revision = 0;

  private readonly listeners = new Set<() => void>();

  public readonly routing: HardwareRoutingController;
  public readonly slots: SlotSessionController;
  public readonly calibration: CalibrationSessionController;
  public readonly generator: GeneratorSessionController;
  public readonly spl: SplSessionController;
  public readonly mixerAudio: MixerWatchAudioController;

  constructor(
    public readonly workspace: WorkspaceLayoutController,
    public readonly sourceStore: SourceStore,
    public readonly mixerWatch: MixerWatchController,
  ) {
    const subscribe = (listener: () => void) => this.subscribe(listener);
    const notify = () => this.notify();
    const getEngine = () => this.engine;
    const persistState = (urlMode: 'push' | 'replace' | 'none') => this.persistState(urlMode);

    this.generator = new GeneratorSessionController({
      subscribe,
      notify,
      getEngine,
      getAvailableOutputChannels: () => this.routing.availableOutputChannels,
      persistState,
    });

    this.routing = new HardwareRoutingController({
      subscribe,
      notify,
      getEngine,
      getWorkspace: () => this.workspace,
      getMixerWatch: () => this.mixerWatch,
      persistState,
      syncWakeLock: () => this.syncWakeLock(),
      isGeneratorEnabled: () => this.generator.genConfig.enabled,
      disableGenerator: () => this.generator.updateGenerator({ enabled: false }),
    });

    this.slots = new SlotSessionController({
      subscribe,
      notify,
      getEngine,
      getSourceStore: () => this.sourceStore,
      getWorkspace: () => this.workspace,
      getAvailableChannels: () => this.routing.availableChannels,
      getGlobalReferenceChannel: () => this.routing.globalReferenceChannel,
      isHardwareDisconnected: () => this.routing.isHardwareDisconnected,
      persistState,
    });

    this.calibration = new CalibrationSessionController({
      subscribe,
      notify,
      getSlotsService: () => this.engine?.slots ?? null,
      persistState,
    });

    this.spl = new SplSessionController({
      subscribe,
      notify,
      getEngine,
      isHardwareDisconnected: () => this.routing.isHardwareDisconnected,
      persistState,
    });

    this.mixerAudio = new MixerWatchAudioController({
      subscribe,
      notify,
      getEngine,
      getWorkspace: () => this.workspace,
      getMixerWatch: () => this.mixerWatch,
      getAudioDevices: () => this.routing.audioDevices,
      getSelectedDeviceId: () => this.routing.selectedDeviceId,
      getSelectedDeviceLabel: () => this.routing.selectedDeviceLabel,
      getGlobalReferenceChannel: () => this.routing.globalReferenceChannel,
      persistState,
    });
  }

  public get calibrationMgr() {
    return this.calibration.calibrationMgr;
  }
  public get audioDevices(): readonly AudioDeviceOption[] {
    return this.routing.audioDevices;
  }
  public get selectedDeviceId(): string {
    return this.routing.selectedDeviceId;
  }
  public set selectedDeviceId(value: string) {
    this.routing.selectedDeviceId = value;
  }
  public get selectedDeviceLabel(): string {
    return this.routing.selectedDeviceLabel;
  }
  public set selectedDeviceLabel(value: string) {
    this.routing.selectedDeviceLabel = value;
  }
  public get availableChannels(): number {
    return this.routing.availableChannels;
  }
  public get availableOutputChannels(): number {
    return this.routing.availableOutputChannels;
  }
  public get globalReferenceChannel(): number {
    return this.routing.globalReferenceChannel;
  }
  public get generatorOutputChannel(): number {
    return this.generator.generatorOutputChannel;
  }
  public get autoReleaseMinutes(): number {
    return this.routing.autoReleaseMinutes;
  }
  public get genConfig(): SignalGeneratorConfig {
    return this.generator.genConfig;
  }
  public set genConfig(value: SignalGeneratorConfig) {
    this.generator.genConfig = value;
  }
  public get isPaused(): boolean {
    return this.routing.isPaused;
  }
  public get hardwareStreamDeferred(): boolean {
    return this.routing.hardwareStreamDeferred;
  }
  public get hardwareDisconnectReason(): 'launch' | 'manual' | 'auto-idle' {
    return this.routing.hardwareDisconnectReason;
  }
  public get audioStatusError(): string {
    return this.routing.audioStatusError;
  }
  public get wakeLockActive(): boolean {
    return this.spl.wakeLockActive;
  }
  public get mixerChannelLevelsDbFs(): Readonly<Record<number, number>> {
    return this.mixerAudio.mixerChannelLevelsDbFs;
  }
  public get isHardwareDisconnected(): boolean {
    return this.routing.isHardwareDisconnected;
  }
  public get mixerWatchAvailableChannels(): number {
    return this.mixerAudio.mixerWatchAvailableChannels;
  }
  public get mixerWatchSampleRate(): number {
    return this.mixerAudio.mixerWatchSampleRate;
  }
  public get mixerWatchStatusNotice(): string {
    return this.mixerAudio.mixerWatchStatusNotice;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public notify(): void {
    this.revision++;
    for (const fn of this.listeners) {
      fn();
    }
  }

  public getLiveSlots(): readonly LiveMeasurementSlotConfig[] {
    return this.slots.getLiveSlots();
  }

  public getLiveSlot(slotId?: string): LiveMeasurementSlotConfig | null {
    return this.slots.getLiveSlot(slotId);
  }

  public getSavedCalibrations(): readonly StoredCalibrationFile[] {
    return this.calibration.getSavedCalibrations();
  }

  public connect(
    session: WorkspaceSessionSnapshot,
    initialSimulatorPreset: LiveMeasurementSlotConfig['simulatorPreset'],
  ): void {
    this.routing.initFromSession(session);
    const hydratedSlots = session.liveSlots.map((slot, idx) =>
      idx === 0 && this.workspace.audioInputMode === 'simulator'
        ? { ...slot, simulatorPreset: initialSimulatorPreset }
        : slot,
    );

    this.engine = new AudioEngine();
    this.engine.slots.setGlobalReferenceChannel(this.routing.globalReferenceChannel);
    this.engine.slots.setLiveSlots(hydratedSlots);
    void this.engine.capture.setMixerWatchConfig(this.mixerWatch.config);

    this.generator.initFromSession(
      session,
      this.engine,
      this.workspace.workspaceMode,
      this.workspace.audioInputMode,
    );
    if (this.workspace.audioInputMode === 'hardware') {
      this.routing.markLaunchHardwareDeferred();
    }
    this.routing.refreshInputDeviceList();

    this.engine.worker.onLiveFrames((frames, mixerTelemetry) => {
      this.mixerAudio.mixerChannelLevelsDbFs = mixerTelemetry?.channelLevelsDbFs ?? {};
      this.sourceStore.live.setFrames(frames, mixerTelemetry?.mixerOnlyFeedbackTracks, {
        trustFrameVisibility: true,
      });
    });
    this.engine.worker.onMeasurementConfigChange(() => {
      this.persistState('none');
      this.notify();
    });
    this.engine.worker.onSplHistoryCheckpoints((checkpoints) => {
      void saveSplShowCheckpointsToDb(checkpoints);
    });
    this.engine.worker.onSplCsvExported((csvText: string) => {
      this.spl.handleCsvExported(csvText);
    });

    void this.hydratePersistentStores();
    this.syncWakeLock();
    this.routing.attachRecovery();
  }

  public disconnect(): void {
    this.routing.detachRecovery();
    this.spl.dispose();
    this.engine?.dispose();
    this.engine = null;
  }

  private async hydratePersistentStores(): Promise<void> {
    const [, , splCheckpoints] = await Promise.all([
      this.sourceStore.loadFromPersistence(),
      this.calibration.hydrateAndSyncEngine(this.engine?.slots ?? null),
      loadAllSplShowCheckpointsFromDb(),
    ]);
    if (this.engine && splCheckpoints.length > 0) {
      this.engine.worker.hydrateSplHistory(splCheckpoints);
    }
    this.persistState('replace');
    this.notify();
  }

  public persistState(urlMode: 'push' | 'replace' | 'none' = 'replace'): void {
    const activeSlot = this.engine?.slots.getLiveSlot(this.sourceStore.selection.activeLiveId);
    const currentSlots = [...(this.engine?.slots.getLiveSlots() ?? [])];

    this.workspace.persist({
      urlMode,
      simulatorPreset: activeSlot?.simulatorPreset ?? 'pa-room-modes',
      selectedSourceId: this.sourceStore.selection.selectedId,
      liveSlots: currentSlots,
      genConfig: this.generator.genConfig,
      hardwareRouting: this.routing.toHardwareRoutingSnapshot(
        this.generator.generatorOutputChannel,
      ),
      mixerWatch: this.mixerWatch.config,
    });
  }

  public flushPendingPersistence(): void {
    this.sourceStore.flushPendingPersistence();
    this.persistState('none');
  }

  public syncWakeLock(): void {
    this.spl.syncWakeLock(this.workspace.workspaceMode, this.routing.isPaused);
  }

  public enforceShowHardwareGeneratorInterlock(): void {
    this.generator.enforceShowHardwareGeneratorInterlock(
      this.workspace.workspaceMode,
      this.workspace.audioInputMode,
    );
  }

  public getEffectiveMixerDeviceIdentity(): MixerDeviceIdentity {
    return this.mixerAudio.getEffectiveMixerDeviceIdentity();
  }

  public syncMixerWatchToEngine(nextConfig = this.mixerWatch.config): void {
    this.mixerAudio.syncMixerWatchToEngine(nextConfig);
  }

  public readonly selectInputSource = (mode: InputSourceMode, deviceId: string): Promise<void> =>
    this.routing.selectInputSource(mode, deviceId);

  public readonly disconnectHardware = (reason: 'manual' | 'auto-idle' = 'manual'): void =>
    this.routing.disconnectHardware(reason);

  public readonly togglePause = (): Promise<void> => this.routing.togglePause();

  public setAutoReleaseMinutes(minutes: number): void {
    this.routing.setAutoReleaseMinutes(minutes);
  }

  public setGlobalReferenceChannel(refCh: number): void {
    this.routing.setGlobalReferenceChannel(refCh);
  }

  public setGeneratorOutputChannel(outCh: number): void {
    this.generator.setGeneratorOutputChannel(outCh);
  }

  public updateGenerator(partial: Partial<SignalGeneratorConfig>): void {
    this.generator.updateGenerator(partial);
  }

  public dismissAudioError(): void {
    this.routing.dismissAudioError();
  }

  public readonly addLiveSlot = (): void => this.slots.addLiveSlot();
  public readonly removeLiveSlot = (slotId: string): void => this.slots.removeLiveSlot(slotId);

  public setSimulatorPreset(
    presetId: LiveMeasurementSlotConfig['simulatorPreset'],
    slotId?: string,
  ): void {
    this.slots.setSimulatorPreset(presetId, slotId);
  }

  public updateLiveSlotMeta(
    slotId: string,
    partial: Partial<
      Pick<
        LiveMeasurementSlotConfig,
        'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel' | 'visible'
      >
    >,
  ): void {
    this.slots.updateLiveSlotMeta(slotId, partial);
  }

  public toggleSourceVisibility(id: string, visible: boolean): void {
    this.slots.toggleSourceVisibility(id, visible);
  }

  public updateMeasurementConfig(
    partial: Partial<MeasurementPipelineConfig>,
    slotId: string,
  ): void {
    this.slots.updateMeasurementConfig(partial, slotId);
  }

  public findAndApplyDelay(slotId?: string): void {
    this.slots.findAndApplyDelay(slotId);
  }

  public resetAveraging(slotId?: string, includeSplInTuning = false): void {
    this.slots.resetAveraging(slotId, includeSplInTuning);
  }

  public resetShowLog(): void {
    this.spl.resetShowLog();
  }

  public exportSplCsv(): void {
    this.spl.exportSplCsv();
  }

  public setSplHistoryWindow(windowSec: SplHistoryWindowSec): void {
    this.spl.setSplHistoryWindow(windowSec);
  }

  public selectCalibration(slotId: string, calId: string | null): void {
    this.calibration.selectCalibration(slotId, calId);
  }

  public deleteCalibration(slotId: string, calId: string): void {
    this.calibration.deleteCalibration(slotId, calId);
  }

  public uploadCalibrationFile(slotId: string, file: File): void {
    this.calibration.uploadCalibrationFile(slotId, file);
  }
}
