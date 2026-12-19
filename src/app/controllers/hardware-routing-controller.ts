// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller managing hardware audio device routing, pause/resume,
 * warm-stream recovery, and auto-release standby (`implements HardwareRoutingTarget`).
 */

import type { AudioEngine } from '../../audio/audio-engine.js';
import type { InputSourceMode } from '../../domain/workspace/types.js';
import {
  type AudioDeviceOption,
  DEFAULT_AUTO_RELEASE_MINUTES,
} from '../../domain/workspace/types.js';
import type {
  HardwareDeviceRoutingSnapshot,
  WorkspaceSessionSnapshot,
} from '../../persistence/workspace-session.js';
import type { HardwareRoutingTarget } from '../../shared-ui/controller-contracts.js';
import { HardwareRecoveryController } from './hardware-recovery-controller.js';
import type { MixerWatchController } from './mixer-watch-controller.js';
import type { WorkspaceLayoutController } from './workspace-layout-controller.js';

/** Host hooks consumed by `HardwareRoutingController`. */
export interface HardwareRoutingHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getEngine: () => AudioEngine | null;
  readonly getWorkspace: () => WorkspaceLayoutController;
  readonly getMixerWatch: () => MixerWatchController;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
  readonly syncWakeLock: () => void;
  readonly isGeneratorEnabled: () => boolean;
  readonly disableGenerator: () => void;
}

/** Manages hardware device selection, global reference routing, pause/standby, and stream recovery. */
export class HardwareRoutingController implements HardwareRoutingTarget {
  public audioDevices: AudioDeviceOption[] = [];
  public selectedDeviceId = '';
  public selectedDeviceLabel = '';
  public availableChannels = 2;
  public availableOutputChannels = 2;
  public globalReferenceChannel = 1;
  public autoReleaseMinutes = DEFAULT_AUTO_RELEASE_MINUTES;
  public isPaused = false;
  public hardwareStreamDeferred = false;
  public hardwareDisconnectReason: 'launch' | 'manual' | 'auto-idle' = 'launch';
  public audioStatusError = '';

  private readonly hardwareRecovery: HardwareRecoveryController;

  constructor(private readonly host: HardwareRoutingHost) {
    this.hardwareRecovery = new HardwareRecoveryController({
      getAudioInputMode: () => this.host.getWorkspace().audioInputMode,
      getIsPaused: () => this.isPaused,
      getHardwareStreamDeferred: () => this.hardwareStreamDeferred,
      getAutoReleaseMinutes: () => this.autoReleaseMinutes,
      hasEngine: () => this.host.getEngine() !== null,
      isHardwareStreamHealthy: () =>
        this.host.getEngine()?.capture.isHardwareStreamHealthy() ?? false,
      recoverHardwareStreamIfInterrupted: () => {
        const engine = this.host.getEngine();
        return engine
          ? engine.capture.recoverHardwareStreamIfInterrupted()
          : Promise.resolve(false);
      },
      onAutoIdleDisconnect: () => this.disconnectHardware('auto-idle'),
      onRecoverySucceeded: () => {
        this.audioStatusError = '';
        this.host.notify();
      },
      onRecoveryFailed: () => {
        this.isPaused = true;
        this.hardwareStreamDeferred = true;
        this.hardwareDisconnectReason = 'launch';
        this.host.getEngine()?.capture.setPaused(true);
        this.host.syncWakeLock();
        this.host.notify();
      },
    });
  }

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public get isHardwareDisconnected(): boolean {
    const workspace = this.host.getWorkspace();
    const engine = this.host.getEngine();
    return (
      workspace.audioInputMode === 'hardware' &&
      (this.hardwareStreamDeferred || !(engine?.capture.hasActiveHardwareCapture() ?? false))
    );
  }

  public initFromSession(session: WorkspaceSessionSnapshot): void {
    this.selectedDeviceId = session.hardwareRouting.selectedDeviceId;
    this.selectedDeviceLabel = session.hardwareRouting.selectedDeviceLabel;
    this.globalReferenceChannel = session.hardwareRouting.globalReferenceChannel;
    this.autoReleaseMinutes =
      session.hardwareRouting.autoReleaseMinutes ?? DEFAULT_AUTO_RELEASE_MINUTES;
    this.isPaused = false;
    this.hardwareStreamDeferred = false;
    this.hardwareDisconnectReason = 'launch';
    this.audioStatusError = '';
  }

  public markLaunchHardwareDeferred(): void {
    this.isPaused = true;
    this.hardwareStreamDeferred = true;
    this.hardwareDisconnectReason = 'launch';
    this.host.getEngine()?.capture.setPaused(true);
  }

  public refreshInputDeviceList(): void {
    const engine = this.host.getEngine();
    if (!engine) return;
    void engine.capture.listInputDevices().then((devices) => {
      if (devices.length > 0) {
        this.audioDevices = devices;
        this.host.notify();
      }
    });
  }

  public attachRecovery(): void {
    this.hardwareRecovery.attach();
  }

  public detachRecovery(): void {
    this.hardwareRecovery.detach();
  }

  public readonly selectInputSource = async (
    mode: InputSourceMode,
    deviceId: string,
  ): Promise<void> => {
    const engine = this.host.getEngine();
    if (!engine) return;
    const workspace = this.host.getWorkspace();
    const mixerWatch = this.host.getMixerWatch();
    const modeChanged = workspace.audioInputMode !== mode;
    workspace.audioInputMode = mode;
    this.audioStatusError = '';
    if (mode === 'hardware') {
      if ((modeChanged || workspace.workspaceMode === 'show') && this.host.isGeneratorEnabled()) {
        this.host.disableGenerator();
      }
      this.selectedDeviceId = deviceId;
      const dev = this.audioDevices.find((d) => d.deviceId === deviceId);
      this.selectedDeviceLabel = dev ? dev.label : '';
    }
    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    this.hardwareStreamDeferred = false;
    if (this.isPaused) {
      this.isPaused = false;
      engine.capture.setPaused(false);
      this.host.syncWakeLock();
    }
    try {
      await engine.capture.setInputMode(mode, this.selectedDeviceId);
      if (mode === 'hardware') {
        this.audioDevices = await engine.capture.listInputDevices();
        this.availableChannels = engine.capture.getAvailableChannels();
        this.availableOutputChannels = engine.capture.getAvailableOutputChannels();
        const activeDev = this.audioDevices.find((d) => d.deviceId === this.selectedDeviceId);
        if (activeDev) {
          this.selectedDeviceLabel = activeDev.label;
        }
        if (mixerWatch.config.deviceMode === 'follow-main') {
          mixerWatch.maybeRecallProfileForDevice(this.selectedDeviceId, this.selectedDeviceLabel);
        }
      }
    } catch (err) {
      workspace.audioInputMode = engine.capture.getInputMode();
      const reason =
        err instanceof Error && err.message
          ? err.message
          : 'Microphone permission denied or unavailable.';
      this.audioStatusError = `Could not open audio input (${reason})`;
    }
    this.host.persistState(modeChanged ? 'push' : 'none');
    workspace.notify();
    this.host.notify();
  };

  public readonly disconnectHardware = (reason: 'manual' | 'auto-idle' = 'manual'): void => {
    const workspace = this.host.getWorkspace();
    const engine = this.host.getEngine();
    if (workspace.audioInputMode !== 'hardware' || !engine) return;
    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    engine.capture.disconnectHardwareStreams();
    this.isPaused = true;
    this.hardwareStreamDeferred = true;
    this.hardwareDisconnectReason = reason;
    this.audioStatusError = '';
    this.host.syncWakeLock();
    this.host.notify();
  };

  public readonly togglePause = async (): Promise<void> => {
    const engine = this.host.getEngine();
    const workspace = this.host.getWorkspace();
    const nextPaused = !this.isPaused;
    this.isPaused = nextPaused;
    engine?.capture.setPaused(this.isPaused);
    this.host.syncWakeLock();

    if (nextPaused) {
      this.hardwareRecovery.schedulePauseAutoReleaseTimer();
      this.host.notify();
      return;
    }

    this.hardwareRecovery.clearPauseAutoReleaseTimer();
    if (workspace.audioInputMode === 'hardware' && engine) {
      this.audioStatusError = '';
      if (this.hardwareStreamDeferred || !engine.capture.isHardwareStreamHealthy()) {
        try {
          await engine.capture.setInputMode('hardware', this.selectedDeviceId);
          this.hardwareStreamDeferred = false;
          this.audioDevices = await engine.capture.listInputDevices();
          this.availableChannels = engine.capture.getAvailableChannels();
          this.availableOutputChannels = engine.capture.getAvailableOutputChannels();
        } catch (err) {
          workspace.audioInputMode = engine.capture.getInputMode();
          const reason =
            err instanceof Error && err.message
              ? err.message
              : 'Microphone permission denied or unavailable.';
          this.audioStatusError = `Could not open microphone (${reason})`;
          this.host.persistState('replace');
          workspace.notify();
        }
      }
    }
    this.host.notify();
  };

  public setAutoReleaseMinutes(minutes: number): void {
    this.autoReleaseMinutes = minutes;
    this.hardwareRecovery.schedulePauseAutoReleaseTimer();
    this.host.persistState('none');
    this.host.notify();
  }

  public setGlobalReferenceChannel(refCh: number): void {
    this.globalReferenceChannel = refCh;
    this.host.getEngine()?.slots.setGlobalReferenceChannel(refCh);
    this.host.persistState('none');
    this.host.notify();
  }

  public dismissAudioError(): void {
    this.audioStatusError = '';
    this.host.notify();
  }

  public toHardwareRoutingSnapshot(generatorOutputChannel: number): HardwareDeviceRoutingSnapshot {
    return {
      selectedDeviceId: this.selectedDeviceId,
      selectedDeviceLabel: this.selectedDeviceLabel,
      globalReferenceChannel: this.globalReferenceChannel,
      generatorOutputChannel,
      autoReleaseMinutes: this.autoReleaseMinutes,
    };
  }
}
