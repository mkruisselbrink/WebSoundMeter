// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Audio session, hardware routing, standby auto-release, calibration, and persistence controller.
 */

import { downloadTextFile } from 'stagebus/utils';
import { AudioEngine } from '../../audio/audio-engine.js';
import type { AudioDeviceOption } from '../../audio/hardware-audio-router.js';
import type { MeasurementPipelineConfig } from '../../dsp/analyzer-pipeline.js';
import type { InputSourceMode, LiveMeasurementSlotConfig } from '../../dsp/dsp-worker-protocol.js';
import type { SignalGeneratorConfig } from '../../dsp/signal-generator.js';
import { DEFAULT_GENERATOR_CONFIG } from '../../dsp/signal-generator.js';
import type { SplHistoryWindowSec } from '../../dsp/spl-history-types.js';
import { CalibrationManager } from '../../persistence/calibration-manager.js';
import {
  clearSplShowCheckpointsFromDb,
  loadAllSplShowCheckpointsFromDb,
  saveSplShowCheckpointsToDb,
} from '../../persistence/session-storage.js';
import type { WorkspaceSessionSnapshot } from '../../persistence/workspace-session.js';
import { DEFAULT_AUTO_RELEASE_MINUTES } from '../../persistence/workspace-session.js';
import type { SourceStore } from '../../state/source-store.js';
import { isLiveSourceId } from '../../state/source-selection-service.js';
import { ScreenWakeLockController } from '../wake-lock.js';
import { HardwareRecoveryController } from './hardware-recovery-controller.js';
import type { MixerDeviceIdentity, MixerWatchController } from './mixer-watch-controller.js';
import type { WorkspaceLayoutController } from './workspace-layout-controller.js';

/**
 * Stateful audio, hardware routing, warm-pause / disconnect standby, calibration,
 * wake-lock, and session-persistence controller for `<web-sound-meter-app>`.
 */
export class AudioSessionController {
  public engine: AudioEngine | null = null;
  public readonly calibrationMgr = new CalibrationManager();

  public audioDevices: AudioDeviceOption[] = [];
  public selectedDeviceId = '';
  public selectedDeviceLabel = '';
  public availableChannels = 2;
  public availableOutputChannels = 2;
  public globalReferenceChannel = 1;
  public generatorOutputChannel = -1;
  public autoReleaseMinutes = DEFAULT_AUTO_RELEASE_MINUTES;
  public genConfig: SignalGeneratorConfig = { ...DEFAULT_GENERATOR_CONFIG };
  public isPaused = false;
  public hardwareStreamDeferred = false;
  public hardwareDisconnectReason: 'launch' | 'manual' | 'auto-idle' = 'launch';
  public audioStatusError = '';
  public wakeLockActive = false;
  public mixerChannelLevelsDbFs: Readonly<Record<number, number>> = {};
  public revision = 0;

  private readonly listeners = new Set<() => void>();

  private readonly wakeLock = new ScreenWakeLockController({
    onChange: (active) => {
      if (this.wakeLockActive !== active) {
        this.wakeLockActive = active;
        this.notify();
      }
    },
  });

  private readonly hardwareRecovery = new HardwareRecoveryController({
    getAudioInputMode: () => this.workspace.audioInputMode,
    getIsPaused: () => this.isPaused,
    getHardwareStreamDeferred: () => this.hardwareStreamDeferred,
    getAutoReleaseMinutes: () => this.autoReleaseMinutes,
    hasEngine: () => this.engine !== null,
    isHardwareStreamHealthy: () => this.engine?.capture.isHardwareStreamHealthy() ?? false,
    recoverHardwareStreamIfInterrupted: () =>
      this.engine
        ? this.engine.capture.recoverHardwareStreamIfInterrupted()
        : Promise.resolve(false),
    onAutoIdleDisconnect: () => this.disconnectHardware('auto-idle'),
    onRecoverySucceeded: () => {
      this.audioStatusError = '';
      this.notify();
    },
    onRecoveryFailed: () => {
      this.isPaused = true;
      this.hardwareStreamDeferred = true;
      this.hardwareDisconnectReason = 'launch';
      this.engine?.capture.setPaused(true);
      this.syncWakeLock();
      this.notify();
    },
  });

  constructor(
    public readonly workspace: WorkspaceLayoutController,
    public readonly sourceStore: SourceStore,
    public readonly mixerWatch: MixerWatchController,
  ) {}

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

  public get isHardwareDisconnected(): boolean {
    return (
      this.workspace.audioInputMode === 'hardware' &&
      (this.hardwareStreamDeferred || !(this.engine?.capture.hasActiveHardwareCapture() ?? false))
    );
  }

  public get mixerWatchAvailableChannels(): number {
    return this.engine?.capture.getMixerWatchAvailableChannels() ?? 16;
  }

  public get mixerWatchSampleRate(): number {
    return this.engine?.capture.getMixerWatchSampleRate() ?? 48000;
  }

  public get mixerWatchStatusNotice(): string {
    return this.engine?.capture.getMixerWatchStatusNotice() ?? '';
  }

  public getLiveSlots(): readonly LiveMeasurementSlotConfig[] {
    return this.engine?.slots.getLiveSlots() ?? [];
  }

  public getLiveSlot(slotId?: string): LiveMeasurementSlotConfig | null {
    return this.engine ? this.engine.slots.getLiveSlot(slotId) : null;
  }

  public getSavedCalibrations() {
    return this.calibrationMgr.getAll();
  }

  public connect(
    session: WorkspaceSessionSnapshot,
    initialSimulatorPreset: LiveMeasurementSlotConfig['simulatorPreset'],
  ): void {
    this.selectedDeviceId = session.hardwareRouting.selectedDeviceId;
    this.selectedDeviceLabel = session.hardwareRouting.selectedDeviceLabel;
    this.globalReferenceChannel = session.hardwareRouting.globalReferenceChannel;
    this.generatorOutputChannel = session.hardwareRouting.generatorOutputChannel;
    this.autoReleaseMinutes =
      session.hardwareRouting.autoReleaseMinutes ?? DEFAULT_AUTO_RELEASE_MINUTES;

    const hydratedSlots = session.liveSlots.map((slot, idx) =>
      idx === 0 && this.workspace.audioInputMode === 'simulator'
        ? { ...slot, simulatorPreset: initialSimulatorPreset }
        : slot,
    );

    this.engine = new AudioEngine();
    this.engine.slots.setGlobalReferenceChannel(this.globalReferenceChannel);
    this.engine.slots.setLiveSlots(hydratedSlots);
    void this.engine.capture.setMixerWatchConfig(this.mixerWatch.config);

    const safeGenConfig =
      this.workspace.workspaceMode === 'show' && this.workspace.audioInputMode === 'hardware'
        ? { ...session.genConfig, enabled: false }
        : session.genConfig;
    this.engine.capture.updateGeneratorConfig(safeGenConfig);
    this.engine.capture.setGeneratorOutputChannel(this.generatorOutputChannel);
    this.genConfig = { ...this.engine.capture.getGeneratorConfig() };

    if (this.workspace.audioInputMode === 'hardware') {
      this.isPaused = true;
      this.hardwareStreamDeferred = true;
      this.hardwareDisconnectReason = 'launch';
      this.engine.capture.setPaused(true);
    }

    void this.engine.capture.listInputDevices().then((devices) => {
      if (devices.length > 0) {
        this.audioDevices = devices;
        this.notify();
      }
    });

    this.engine.worker.onLiveFrames((frames, mixerTelemetry) => {
      this.mixerChannelLevelsDbFs = mixerTelemetry?.channelLevelsDbFs ?? {};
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
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      downloadTextFile(csvText, `websoundmeter-spl-log-${stamp}.csv`, 'text/csv;charset=utf-8');
    });

    void this.hydratePersistentStores();
    this.syncWakeLock();
    this.hardwareRecovery.attach();
  }

  public disconnect(): void {
    this.hardwareRecovery.detach();
    this.wakeLock.dispose();
    this.engine?.dispose();
    this.engine = null;
  }

  private async hydratePersistentStores(): Promise<void> {
    const [, , splCheckpoints] = await Promise.all([
      this.sourceStore.loadFromPersistence(),
      this.calibrationMgr.hydrateAndSyncEngine(this.engine?.slots ?? null),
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
      genConfig: this.genConfig,
      hardwareRouting: {
        selectedDeviceId: this.selectedDeviceId,
        selectedDeviceLabel: this.selectedDeviceLabel,
        globalReferenceChannel: this.globalReferenceChannel,
        generatorOutputChannel: this.generatorOutputChannel,
        autoReleaseMinutes: this.autoReleaseMinutes,
      },
      mixerWatch: this.mixerWatch.config,
    });
  }

  public flushPendingPersistence(): void {
    this.sourceStore.flushPendingPersistence();
    this.persistState('none');
  }

  public syncWakeLock(): void {
    void this.wakeLock.setDesired(this.workspace.workspaceMode === 'show' && !this.isPaused);
  }

  public enforceShowHardwareGeneratorInterlock(): void {
    if (
      this.workspace.workspaceMode === 'show' &&
      this.workspace.audioInputMode === 'hardware' &&
      this.genConfig.enabled
    ) {
      this.updateGenerator({ enabled: false });
    }
  }

  public getEffectiveMixerDeviceIdentity(): MixerDeviceIdentity {
    if (this.workspace.audioInputMode !== 'hardware') {
      return { deviceId: '', deviceLabel: '' };
    }
    if (
      this.mixerWatch.config.deviceMode === 'separate-device' &&
      this.mixerWatch.config.separateDeviceId
    ) {
      return {
        deviceId: this.mixerWatch.config.separateDeviceId,
        deviceLabel: this.mixerWatch.config.separateDeviceLabel,
      };
    }
    return {
      deviceId: this.selectedDeviceId,
      deviceLabel: this.selectedDeviceLabel,
    };
  }

  public syncMixerWatchToEngine(nextConfig = this.mixerWatch.config): void {
    if (!this.engine) {
      this.persistState('none');
      return;
    }
    void this.engine.capture.setMixerWatchConfig(nextConfig).then(() => {
      if (this.engine) {
        this.mixerWatch.syncFromEngine(this.engine.capture.getMixerWatchConfig());
      }
      this.persistState('none');
      this.notify();
    });
  }

  public readonly selectInputSource = async (
    mode: InputSourceMode,
    deviceId: string,
  ): Promise<void> => {
    if (!this.engine) return;
    const modeChanged = this.workspace.audioInputMode !== mode;
    this.workspace.audioInputMode = mode;
    this.audioStatusError = '';
    if (mode === 'hardware') {
      if ((modeChanged || this.workspace.workspaceMode === 'show') && this.genConfig.enabled) {
        this.updateGenerator({ enabled: false });
      }
      this.selectedDeviceId = deviceId;
      const dev = this.audioDevices.find((d) => d.deviceId === deviceId);
      this.selectedDeviceLabel = dev ? dev.label : '';
    }
    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    this.hardwareStreamDeferred = false;
    if (this.isPaused) {
      this.isPaused = false;
      this.engine.capture.setPaused(false);
      this.syncWakeLock();
    }
    try {
      await this.engine.capture.setInputMode(mode, this.selectedDeviceId);
      if (mode === 'hardware') {
        this.audioDevices = await this.engine.capture.listInputDevices();
        this.availableChannels = this.engine.capture.getAvailableChannels();
        this.availableOutputChannels = this.engine.capture.getAvailableOutputChannels();
        const activeDev = this.audioDevices.find((d) => d.deviceId === this.selectedDeviceId);
        if (activeDev) {
          this.selectedDeviceLabel = activeDev.label;
        }
        if (this.mixerWatch.config.deviceMode === 'follow-main') {
          this.mixerWatch.maybeRecallProfileForDevice(
            this.selectedDeviceId,
            this.selectedDeviceLabel,
          );
        }
      }
    } catch (err) {
      this.workspace.audioInputMode = this.engine.capture.getInputMode();
      const reason =
        err instanceof Error && err.message
          ? err.message
          : 'Microphone permission denied or unavailable.';
      this.audioStatusError = `Could not open audio input (${reason})`;
    }
    this.persistState(modeChanged ? 'push' : 'none');
    this.workspace.notify();
    this.notify();
  };

  public readonly disconnectHardware = (reason: 'manual' | 'auto-idle' = 'manual'): void => {
    if (this.workspace.audioInputMode !== 'hardware' || !this.engine) return;
    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    this.engine.capture.disconnectHardwareStreams();
    this.isPaused = true;
    this.hardwareStreamDeferred = true;
    this.hardwareDisconnectReason = reason;
    this.audioStatusError = '';
    this.syncWakeLock();
    this.notify();
  };

  public readonly togglePause = async (): Promise<void> => {
    const nextPaused = !this.isPaused;
    this.isPaused = nextPaused;
    this.engine?.capture.setPaused(this.isPaused);
    this.syncWakeLock();

    if (nextPaused) {
      this.hardwareRecovery.schedulePauseAutoReleaseTimer();
      this.notify();
      return;
    }

    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    if (this.workspace.audioInputMode === 'hardware' && this.engine) {
      this.audioStatusError = '';
      if (this.hardwareStreamDeferred || !this.engine.capture.isHardwareStreamHealthy()) {
        try {
          await this.engine.capture.setInputMode('hardware', this.selectedDeviceId);
          this.hardwareStreamDeferred = false;
          this.audioDevices = await this.engine.capture.listInputDevices();
          this.availableChannels = this.engine.capture.getAvailableChannels();
          this.availableOutputChannels = this.engine.capture.getAvailableOutputChannels();
        } catch (err) {
          this.workspace.audioInputMode = this.engine.capture.getInputMode();
          const reason =
            err instanceof Error && err.message
              ? err.message
              : 'Microphone permission denied or unavailable.';
          this.audioStatusError = `Could not open microphone (${reason})`;
          this.persistState('replace');
          this.workspace.notify();
        }
      }
    }
    this.notify();
  };

  public setAutoReleaseMinutes(minutes: number): void {
    this.autoReleaseMinutes = minutes;
    this.hardwareRecovery.schedulePauseAutoReleaseTimer();
    this.persistState('none');
    this.notify();
  }

  public setGlobalReferenceChannel(refCh: number): void {
    this.globalReferenceChannel = refCh;
    this.engine?.slots.setGlobalReferenceChannel(refCh);
    this.persistState('none');
    this.notify();
  }

  public setGeneratorOutputChannel(outCh: number): void {
    this.generatorOutputChannel = outCh;
    this.engine?.capture.setGeneratorOutputChannel(outCh);
    this.persistState('none');
    this.notify();
  }

  public updateGenerator(partial: Partial<SignalGeneratorConfig>): void {
    if (!this.engine) return;
    this.engine.capture.updateGeneratorConfig(partial);
    this.genConfig = { ...this.engine.capture.getGeneratorConfig() };
    this.persistState('none');
    this.notify();
  }

  public dismissAudioError(): void {
    this.audioStatusError = '';
    this.notify();
  }

  public readonly addLiveSlot = (): void => {
    if (!this.engine) return;
    const created = this.engine.slots.addLiveSlot();
    this.sourceStore.selection.select(created.id);
    this.persistState('replace');
    this.notify();
  };

  public readonly removeLiveSlot = (slotId: string): void => {
    if (!this.engine || this.engine.slots.getLiveSlots().length <= 1) return;
    this.engine.slots.removeLiveSlot(slotId);
    this.sourceStore.removeLiveSource(slotId);
    this.persistState('replace');
    this.notify();
  };

  public setSimulatorPreset(
    presetId: LiveMeasurementSlotConfig['simulatorPreset'],
    slotId?: string,
  ): void {
    this.engine?.slots.setSimulatorPreset(presetId, slotId);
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
    this.engine?.slots.updateLiveSlot(slotId, partial);
    this.persistState(partial.simulatorPreset !== undefined ? 'push' : 'none');
    this.notify();
  }

  public toggleSourceVisibility(id: string, visible: boolean): void {
    if (isLiveSourceId(id)) {
      this.engine?.slots.updateLiveSlot(id, { visible });
      this.persistState('none');
      this.notify();
      return;
    }
    this.sourceStore.toggleVisibility(id, visible);
    this.persistState('none');
  }

  public updateMeasurementConfig(
    partial: Partial<MeasurementPipelineConfig>,
    slotId: string,
  ): void {
    this.engine?.slots.updateMeasurementConfig(partial, slotId);
    this.persistState('none');
    this.notify();
  }

  public findAndApplyDelay(slotId?: string): void {
    const targetId = slotId ?? this.sourceStore.selection.activeLiveId;
    this.engine?.slots.findAndApplyDelay(targetId);
  }

  public resetAveraging(slotId?: string, includeSplInTuning = false): void {
    const targetId = slotId ?? this.sourceStore.selection.activeLiveId;
    this.engine?.slots.resetAveraging(targetId);
    if (includeSplInTuning && this.workspace.workspaceMode !== 'show') {
      this.engine?.worker.resetSplHistory(targetId);
    }
  }

  public resetShowLog(): void {
    this.engine?.worker.resetSplHistory();
    void clearSplShowCheckpointsFromDb();
  }

  public exportSplCsv(): void {
    this.engine?.worker.exportSplCsv();
  }

  public setSplHistoryWindow(windowSec: SplHistoryWindowSec): void {
    this.engine?.worker.setSplHistoryWindow(windowSec);
  }

  public selectCalibration(slotId: string, calId: string | null): void {
    this.calibrationMgr.selectForSlot(slotId, calId, this.engine?.slots ?? null);
    this.persistState('none');
    this.notify();
  }

  public deleteCalibration(slotId: string, calId: string): void {
    this.calibrationMgr.deleteCalibration(calId, this.engine?.slots ?? null);
    this.persistState('none');
    this.notify();
  }

  public uploadCalibrationFile(slotId: string, file: File): void {
    void this.calibrationMgr
      .uploadFileForSlot(slotId, file, this.engine?.slots ?? null)
      .then(() => {
        this.persistState('none');
        this.notify();
      });
  }
}
