// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Capture, hardware routing, generator, and Mixer Watch device sub-API (`engine.capture`).
 */

import {
  type MixerWatchSessionConfig,
  collectEnabledMixerPhysicalChannels,
  createDefaultMixerWatchSessionConfig,
} from '../domain/mixer-watch/model.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from '../dsp/dsp-worker-protocol.js';
import { DEFAULT_GENERATOR_CONFIG, type SignalGeneratorConfig } from '../dsp/signal-generator.js';
import { recoverHardwareStreams, updateSecondaryMixerStream } from './audio-engine-hardware.js';
import type { MixerWatchTelemetry } from './audio-engine-worker-bridge.js';
import { DualDeviceCaptureCoordinator } from './dual-device-capture.js';
import type { AudioDeviceOption } from './hardware-audio-router.js';

/** Host hooks consumed by `AudioEngineCaptureService` to coordinate with slots and worker. */
export interface AudioEngineCaptureHost {
  readonly sendToWorker: (msg: WorkerInboundMessage) => void;
  readonly getPrimarySlot: () => LiveMeasurementSlotConfig;
  readonly getSlot: (slotId: string) => LiveMeasurementSlotConfig;
  readonly updateSlot: (slotId: string, partial: Partial<LiveMeasurementSlotConfig>) => void;
  readonly updatePrimarySampleRate: (sampleRate: number, slotId: string) => void;
  readonly collectActivePhysicalChannels: (mixerWatchConfig: MixerWatchSessionConfig) => number[];
  readonly syncSlotsToRouterAndWorker: () => void;
  readonly getLatestMixerTelemetry: () => MixerWatchTelemetry;
}

/** Composed audio hardware capture, generator, and Mixer Watch stream API (`engine.capture`). */
export class AudioEngineCaptureService {
  private readonly coordinator: DualDeviceCaptureCoordinator;
  private inputMode: InputSourceMode = 'simulator';
  private inputModeSwitchSeq = 0;
  private generatorConfig: SignalGeneratorConfig = { ...DEFAULT_GENERATOR_CONFIG };
  private mixerWatchConfig: MixerWatchSessionConfig = createDefaultMixerWatchSessionConfig();
  private selectedDeviceId = '';
  private isPaused = false;

  constructor(private readonly host: AudioEngineCaptureHost) {
    this.coordinator = new DualDeviceCaptureCoordinator({
      onPrimaryFallbackChunk: (channels) => {
        this.host.sendToWorker({ type: 'audio-chunk', channels });
      },
      onMixerFallbackChunk: (channels) => {
        this.host.sendToWorker({ type: 'mixer-audio-chunk', channels });
      },
    });
  }

  public initWorkerRingBuffers(): void {
    try {
      const share = this.coordinator.canShareRingBuffer();
      this.host.sendToWorker({
        type: 'init',
        sampleRate: 48000,
        ringBufferStorage: share ? this.coordinator.ringBufferStorage : undefined,
        mixerRingBufferStorage: share ? this.coordinator.mixerRingBufferStorage : undefined,
      });
    } catch {
      this.coordinator.downgradeToLocalRingBuffers();
      this.host.sendToWorker({ type: 'init', sampleRate: 48000 });
    }
  }

  public syncPrimaryAndMixerRouting(
    slots: readonly LiveMeasurementSlotConfig[],
    globalReferenceChannel: number,
    primarySampleRate: number,
  ): void {
    const tapMap = this.coordinator.primaryRouter.setActivePhysicalChannels(
      this.host.collectActivePhysicalChannels(this.mixerWatchConfig),
    );
    this.host.sendToWorker({
      type: 'sync-live-slots',
      slots,
      channelTapMap: tapMap,
      globalReferenceChannel,
    });
    this.syncMixerWatchToWorker(primarySampleRate, tapMap);
  }

  public syncMixerWatchToWorker(
    primarySampleRate: number,
    primaryTapMap?: Record<number, number>,
  ): void {
    const useSeparate = this.coordinator.isSeparateMixerActive(
      this.inputMode === 'hardware',
      this.selectedDeviceId,
      this.mixerWatchConfig,
    );
    const tapMap = useSeparate
      ? this.coordinator.secondaryMixerRouter.setActivePhysicalChannels(
          collectEnabledMixerPhysicalChannels(this.mixerWatchConfig, -1),
        )
      : (primaryTapMap ?? this.coordinator.primaryRouter.getChannelTapMap());
    const mixerSr = useSeparate
      ? this.coordinator.secondaryMixerRouter.getSampleRate()
      : primarySampleRate;

    this.host.sendToWorker({
      type: 'sync-mixer-watch',
      config: this.mixerWatchConfig,
      channelTapMap: tapMap,
      mixerSampleRate: mixerSr,
      useSeparateRingBuffer: useSeparate,
    });
  }

  public getInputMode(): InputSourceMode {
    return this.inputMode;
  }

  public getMixerWatchConfig(): MixerWatchSessionConfig {
    return this.mixerWatchConfig;
  }

  public getMixerWatchAvailableChannels(): number {
    if (this.inputMode === 'simulator') return 16;
    if (
      this.coordinator.isSeparateMixerActive(true, this.selectedDeviceId, this.mixerWatchConfig) &&
      this.coordinator.secondaryMixerRouter.isStreamHealthy()
    ) {
      return this.coordinator.secondaryMixerRouter.getAvailableChannels();
    }
    return this.coordinator.primaryRouter.getAvailableChannels();
  }

  public getMixerWatchSampleRate(): number {
    if (
      this.inputMode === 'hardware' &&
      this.mixerWatchConfig.deviceMode === 'separate-device' &&
      this.coordinator.secondaryMixerRouter.isStreamHealthy()
    ) {
      return this.coordinator.secondaryMixerRouter.getSampleRate();
    }
    return this.host.getPrimarySlot().config.sampleRate;
  }

  public getMixerWatchStatusNotice(): string {
    return this.coordinator.getStatusNotice();
  }

  public getLatestMixerTelemetry(): MixerWatchTelemetry {
    return this.host.getLatestMixerTelemetry();
  }

  public async setMixerWatchConfig(nextConfig: MixerWatchSessionConfig): Promise<void> {
    const prev = this.mixerWatchConfig;
    this.mixerWatchConfig = nextConfig;
    this.coordinator.clearStatusNotice();
    const res = await updateSecondaryMixerStream(
      {
        capture: this.coordinator,
        selectedDeviceId: this.selectedDeviceId,
        isPaused: this.isPaused,
        isHardwareMode: this.inputMode === 'hardware',
      },
      prev,
      nextConfig,
    );
    this.mixerWatchConfig = res.config;
    if (res.shouldSync) {
      this.host.syncSlotsToRouterAndWorker();
    }
  }

  public getGeneratorConfig(): SignalGeneratorConfig {
    return this.generatorConfig;
  }

  public getPaused(): boolean {
    return this.isPaused;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.host.sendToWorker({ type: 'pause', paused });
    this.coordinator.setPaused(paused);
  }

  /** Stops active OS `MediaStreamTrack`s while keeping hardware mode and routing settings intact. */
  public disconnectHardwareStreams(): void {
    this.isPaused = true;
    this.host.sendToWorker({ type: 'pause', paused: true });
    this.coordinator.stopAllStreams(false);
  }

  public hasActiveHardwareCapture(): boolean {
    return this.coordinator.hasActiveCapture();
  }

  public updateGeneratorConfig(partial: Partial<SignalGeneratorConfig>): void {
    this.generatorConfig = { ...this.generatorConfig, ...partial };
    this.host.sendToWorker({ type: 'update-generator-config', config: partial });
    this.coordinator.primaryRouter.updateGeneratorConfig(this.generatorConfig);
  }

  public listInputDevices(): Promise<AudioDeviceOption[]> {
    return this.coordinator.listInputDevices();
  }

  public getAvailableChannels(): number {
    return this.coordinator.primaryRouter.getAvailableChannels();
  }

  public getAvailableOutputChannels(): number {
    return this.coordinator.primaryRouter.getAvailableOutputChannels();
  }

  public setGeneratorOutputChannel(outputChannel: number): void {
    this.coordinator.primaryRouter.setGeneratorOutputChannel(outputChannel);
  }

  public async setInputMode(
    mode: InputSourceMode,
    deviceId?: string,
    measChannel?: number,
    refChannel?: number,
    slotId: string = this.host.getPrimarySlot().id,
  ): Promise<void> {
    const switchSeq = ++this.inputModeSwitchSeq;
    this.inputMode = mode;
    if (measChannel !== undefined || refChannel !== undefined) {
      const slot = this.host.getSlot(slotId);
      this.host.updateSlot(slot.id, {
        measurementChannel: measChannel ?? slot.measurementChannel,
        referenceChannel: refChannel ?? slot.referenceChannel,
      });
    }

    if (mode === 'simulator') {
      this.coordinator.stopAllStreams();
      this.host.sendToWorker({ type: 'set-input-mode', mode: 'simulator' });
      this.syncMixerWatchToWorker(this.host.getPrimarySlot().config.sampleRate);
      return;
    }

    if (deviceId !== undefined) {
      this.selectedDeviceId = deviceId;
    }

    try {
      const hwSampleRate = await this.coordinator.startPrimaryStream({
        deviceId: this.selectedDeviceId,
        activePhysicalChannels: this.host.collectActivePhysicalChannels(this.mixerWatchConfig),
        generatorConfig: this.generatorConfig,
        isPaused: this.isPaused,
      });

      if (switchSeq !== this.inputModeSwitchSeq) {
        if (this.inputMode === 'simulator') {
          this.coordinator.stopAllStreams();
        }
        return;
      }

      const primarySlot = this.host.getPrimarySlot();
      if (hwSampleRate !== primarySlot.config.sampleRate) {
        this.host.updatePrimarySampleRate(hwSampleRate, primarySlot.id);
      }

      if (
        !this.isPaused &&
        this.coordinator.isSeparateMixerActive(true, this.selectedDeviceId, this.mixerWatchConfig)
      ) {
        this.mixerWatchConfig = await this.coordinator.startSecondaryMixerStream({
          isHardwareMode: true,
          selectedDeviceId: this.selectedDeviceId,
          isPaused: this.isPaused,
          config: this.mixerWatchConfig,
        });
      } else {
        this.coordinator.secondaryMixerRouter.stopStream();
      }
      this.host.syncSlotsToRouterAndWorker();
      this.host.sendToWorker({ type: 'set-input-mode', mode: 'hardware' });
    } catch (err) {
      if (switchSeq === this.inputModeSwitchSeq) {
        this.inputMode = 'simulator';
        this.coordinator.secondaryMixerRouter.stopStream();
        this.host.sendToWorker({ type: 'set-input-mode', mode: 'simulator' });
      }
      throw err;
    }
  }

  public isHardwareStreamHealthy(): boolean {
    return this.coordinator.primaryRouter.isStreamHealthy();
  }

  public async recoverHardwareStreamIfInterrupted(): Promise<boolean> {
    return recoverHardwareStreams({
      capture: this.coordinator,
      selectedDeviceId: this.selectedDeviceId,
      isPaused: this.isPaused,
      isHardwareMode: this.inputMode === 'hardware',
      mixerWatchConfig: this.mixerWatchConfig,
      getPrimarySampleRate: () => this.host.getPrimarySlot().config.sampleRate,
      onPrimarySampleRateChanged: (sr) => {
        this.host.updatePrimarySampleRate(sr, this.host.getPrimarySlot().id);
      },
      onMixerConfigUpdated: (updated) => {
        this.mixerWatchConfig = updated;
      },
      onSyncRequired: () => this.host.syncSlotsToRouterAndWorker(),
    });
  }

  public dispose(): void {
    this.coordinator.dispose();
  }
}
