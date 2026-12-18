// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure, zero-DOM multi-slot DSP & 32-channel Mixer Watch worker runtime.
 *
 * Instantiated by `dsp.worker.ts` in production and directly by Vitest unit tests
 * without requiring Web Worker globals or timers.
 */

import { parseCalibrationFile } from 'stagebus/acoustics';
import {
  createDefaultMixerWatchSessionConfig,
  type MixerWatchSessionConfig,
} from '../domain/mixer-watch/model.js';
import {
  DEFAULT_MEASUREMENT_CONFIG,
  MeasurementPipeline,
  type MeasurementPipelineConfig,
  REFERENCE_CHANNEL_GLOBAL,
  splitMeasurementConfigPartial,
} from './analyzer-pipeline.js';
import {
  type DspWorkerCommandTarget,
  type LiveSlotRuntime,
  type WorkerPostMessageFn,
  dispatchWorkerInboundMessage,
} from './dsp-worker-message-router.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from './dsp-worker-protocol.js';
import {
  applyMeasurementConfigUpdate,
  buildSlotFramesWithSplHistory,
  buildSlotSnapshotFrames,
  collectSplCheckpoints,
  evaluateWorkerTickFrames,
  routeHardwareAudioToSlots,
  syncLiveSlotRuntimes,
} from './dsp-worker-slot-sync.js';
import { MixerInputWatchScanner } from './mixer-watch-scanner.js';
import {
  MIXER_CAPTURE_TAP_SLOTS,
  MultiChannelRingBuffer,
  type RingBufferStorage,
  TOTAL_RING_BUFFER_SLOTS,
} from './ring-buffer.js';
import { SignalGenerator, type SignalGeneratorConfig } from './signal-generator.js';
import { SimulatedStageMixerRig } from './simulated-stage-mixer-rig.js';
import { formatSplHistoryCsv } from './spl-csv-export.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from './spl-history-types.js';
import {
  type SimulatorPresetId,
  type SimulatorRigConfig,
  SyntheticAcousticRig,
} from './synthetic-rig.js';

export type { WorkerPostMessageFn };

const SIM_CHUNK_SIZE = 2048;
const HW_READ_CHUNK_SIZE = 4096;

/** Multi-slot DSP and 32-channel Mixer Watch execution runtime used by the DSP worker and tests. */
export class DspWorkerRuntime implements DspWorkerCommandTarget {
  private sampleRate = 48000;
  private inputMode: InputSourceMode = 'simulator';
  private paused = false;
  private channelTapMap: Record<number, number> = { 0: 0, 1: 1 };
  private mixerChannelTapMap: Record<number, number> = {};
  private useSeparateMixerRingBuffer = false;
  private globalReferenceChannel = 1;
  private currentSplWindowSec: SplHistoryWindowSec = 900;
  private ticksSinceCheckpoint = 0;

  private readonly generator = new SignalGenerator(48000);
  private readonly mixerWatchScanner = new MixerInputWatchScanner(48000);
  private readonly stageMixerSim = new SimulatedStageMixerRig(48000);
  private ringBuffer: MultiChannelRingBuffer | null = null;
  private mixerRingBuffer: MultiChannelRingBuffer | null = null;
  private readonly slots = new Map<string, LiveSlotRuntime>();

  private readonly simRefBuf = new Float32Array(SIM_CHUNK_SIZE);
  private readonly simMeasBuf = new Float32Array(SIM_CHUNK_SIZE);
  private readonly hwReadChannels: Float32Array[] = Array.from(
    { length: TOTAL_RING_BUFFER_SLOTS },
    () => new Float32Array(HW_READ_CHUNK_SIZE),
  );
  private readonly mixerHwReadChannels: Float32Array[] = Array.from(
    { length: MIXER_CAPTURE_TAP_SLOTS },
    () => new Float32Array(HW_READ_CHUNK_SIZE),
  );
  private readonly zeroHwChannel = new Float32Array(HW_READ_CHUNK_SIZE);

  constructor(private readonly postMessage: WorkerPostMessageFn) {
    this.mixerWatchScanner.updateConfig(createDefaultMixerWatchSessionConfig());
    this.getOrCreateSlotRuntime('live-measurement');
  }

  public get isPaused(): boolean {
    return this.paused;
  }

  private createDefaultPrimarySlot(): LiveMeasurementSlotConfig {
    return {
      id: 'live-measurement',
      name: 'Live Measurement',
      color: '#38bdf8',
      visible: true,
      simulatorPreset: 'pa-room-modes',
      measurementChannel: 0,
      referenceChannel: REFERENCE_CHANNEL_GLOBAL,
      config: { ...DEFAULT_MEASUREMENT_CONFIG, sampleRate: this.sampleRate },
      activeCalibrationId: null,
    };
  }

  private getOrCreateSlotRuntime = (slotId: string): LiveSlotRuntime => {
    let rt = this.slots.get(slotId);
    if (!rt) {
      const primary = this.slots.values().next().value;
      const def = this.createDefaultPrimarySlot();
      const sharedPartial = primary
        ? splitMeasurementConfigPartial(primary.slot.config).sharedPartial
        : {};
      const slotCfg: LiveMeasurementSlotConfig = {
        ...def,
        id: slotId,
        config: { ...def.config, ...sharedPartial, sampleRate: this.sampleRate },
      };
      const pipeline = new MeasurementPipeline(slotCfg.config);
      pipeline.setSplHistoryWindowSec(this.currentSplWindowSec);
      rt = {
        slot: slotCfg,
        pipeline,
        simulatorRig: new SyntheticAcousticRig(this.sampleRate, slotCfg.simulatorPreset),
      };
      this.slots.set(slotCfg.id, rt);
    }
    return rt;
  };

  public init(params: {
    readonly sampleRate: number;
    readonly ringBufferStorage?: RingBufferStorage;
    readonly mixerRingBufferStorage?: RingBufferStorage;
  }): void {
    this.propagateSampleRate(params.sampleRate || 48000);
    if (params.ringBufferStorage) {
      this.ringBuffer = new MultiChannelRingBuffer(params.ringBufferStorage);
    }
    if (params.mixerRingBufferStorage) {
      this.mixerRingBuffer = new MultiChannelRingBuffer(params.mixerRingBufferStorage);
    }
  }

  public setInputMode(mode: InputSourceMode): void {
    if (mode === 'hardware') {
      this.ringBuffer?.clear();
      this.mixerRingBuffer?.clear();
    }
    this.inputMode = mode;
    this.mixerWatchScanner.reset();
    this.stageMixerSim.reset();
    for (const rt of this.slots.values()) {
      rt.pipeline.resetAveraging();
    }
  }

  public syncLiveSlots(params: {
    readonly slots: readonly LiveMeasurementSlotConfig[];
    readonly channelTapMap: Record<number, number>;
    readonly globalReferenceChannel?: number;
  }): void {
    this.channelTapMap = { ...params.channelTapMap };
    if (!this.useSeparateMixerRingBuffer) {
      this.mixerChannelTapMap = { ...params.channelTapMap };
    }
    const prevGlobalRef = this.globalReferenceChannel;
    if (typeof params.globalReferenceChannel === 'number') {
      this.globalReferenceChannel = params.globalReferenceChannel;
    }
    syncLiveSlotRuntimes({
      slots: this.slots,
      incomingSlots: params.slots,
      prevGlobalRef,
      nextGlobalRef: this.globalReferenceChannel,
      sampleRate: this.sampleRate,
      inputMode: this.inputMode,
      currentSplWindowSec: this.currentSplWindowSec,
    });
  }

  public syncMixerWatch(params: {
    readonly config: MixerWatchSessionConfig;
    readonly channelTapMap: Record<number, number>;
    readonly mixerSampleRate?: number;
    readonly useSeparateRingBuffer?: boolean;
  }): void {
    const nextSeparate = Boolean(params.useSeparateRingBuffer);
    if (nextSeparate !== this.useSeparateMixerRingBuffer) {
      this.mixerRingBuffer?.clear();
      this.mixerWatchScanner.reset();
    }
    this.useSeparateMixerRingBuffer = nextSeparate;
    this.mixerChannelTapMap = { ...params.channelTapMap };
    const targetSr =
      this.inputMode === 'simulator' ? this.sampleRate : params.mixerSampleRate || this.sampleRate;
    this.mixerWatchScanner.setSampleRate(targetSr);
    this.mixerWatchScanner.updateConfig(params.config);
  }

  public setSimulatorPreset(slotId: string, preset: SimulatorPresetId | SimulatorRigConfig): void {
    const rt = this.getOrCreateSlotRuntime(slotId);
    rt.simulatorRig.setConfig(preset);
    if (typeof preset === 'string') {
      rt.slot = { ...rt.slot, simulatorPreset: preset };
    }
    rt.pipeline.resetAveraging();
    this.mixerWatchScanner.reset();
    this.postMessage({
      type: 'simulator-config-updated',
      slotId: rt.slot.id,
      config: rt.simulatorRig.getConfig(),
    });
  }

  public updateMeasurementConfig(slotId: string, config: Partial<MeasurementPipelineConfig>): void {
    if (config.sampleRate !== undefined && config.sampleRate !== this.sampleRate) {
      this.propagateSampleRate(config.sampleRate);
    }
    applyMeasurementConfigUpdate({
      slots: this.slots,
      getOrCreateSlotRuntime: this.getOrCreateSlotRuntime,
      postMessage: this.postMessage,
      slotId,
      config,
    });
  }

  public updateGeneratorConfig(config: Partial<SignalGeneratorConfig>): void {
    this.generator.updateConfig(config);
  }

  public loadCalibration(slotId: string, text: string, name: string): void {
    const rt = this.getOrCreateSlotRuntime(slotId);
    const curve = parseCalibrationFile(text, name);
    rt.pipeline.setCalibrationCurve(curve);
    rt.pipeline.updateConfig({ calibrationEnabled: curve.points.length > 0 });
    rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
    this.postMessage({
      type: 'calibration-loaded',
      slotId: rt.slot.id,
      name: curve.name,
      pointCount: curve.points.length,
    });
  }

  public clearCalibration(slotId: string): void {
    const rt = this.getOrCreateSlotRuntime(slotId);
    rt.pipeline.setCalibrationCurve(null);
    rt.pipeline.updateConfig({ calibrationEnabled: false });
    rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
  }

  public findDelay(slotId: string): void {
    const rt = this.getOrCreateSlotRuntime(slotId);
    const estimate = rt.pipeline.findDelayNow();
    this.postMessage({ type: 'delay-found', slotId: rt.slot.id, estimate });
  }

  public applyEstimatedDelay(slotId: string): void {
    const rt = this.getOrCreateSlotRuntime(slotId);
    const est = rt.pipeline.findDelayNow();
    const roundedMs = Math.round(est.delayMs * 100) / 100;
    rt.pipeline.updateConfig({ delayMs: roundedMs });
    rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
    this.postMessage({
      type: 'measurement-config-updated',
      slotId: rt.slot.id,
      config: rt.pipeline.getConfig(),
    });
  }

  public resetAveraging(slotId?: string): void {
    if (slotId) {
      this.getOrCreateSlotRuntime(slotId).pipeline.resetAveraging();
    } else {
      for (const rt of this.slots.values()) {
        rt.pipeline.resetAveraging();
      }
      this.mixerWatchScanner.reset();
    }
    const frames = buildSlotSnapshotFrames(this.slots.values());
    if (frames.length > 0) {
      this.postMessage({
        type: 'measurement-frames',
        frames,
        mixerTelemetry: { channelLevelsDbFs: {}, mixerOnlyFeedbackTracks: [] },
      });
    }
  }

  public resetSplHistory(slotId?: string): void {
    if (slotId) {
      this.getOrCreateSlotRuntime(slotId).pipeline.resetSplHistory();
    } else {
      for (const rt of this.slots.values()) {
        rt.pipeline.resetSplHistory();
      }
    }
    const frames = buildSlotSnapshotFrames(this.slots.values());
    if (frames.length > 0) {
      this.postMessage({ type: 'measurement-frames', frames });
    }
  }

  public setSplHistoryWindow(windowSec: SplHistoryWindowSec): void {
    this.currentSplWindowSec = windowSec;
    const frames = buildSlotFramesWithSplHistory(this.slots.values(), windowSec, true);
    if (frames.length > 0) {
      this.postMessage({ type: 'measurement-frames', frames });
    }
  }

  public hydrateSplHistory(checkpoints: readonly SplHistoryCheckpoint[]): void {
    for (const cp of checkpoints) {
      this.slots.get(cp.id)?.pipeline.getSplHistoryTracker().hydrateCheckpoint(cp);
    }
    const frames = buildSlotFramesWithSplHistory(this.slots.values(), this.currentSplWindowSec);
    if (frames.length > 0) {
      this.postMessage({ type: 'measurement-frames', frames });
    }
  }

  public exportSplCsv(): void {
    const slotTrackers = Array.from(this.slots.values()).map((rt) => ({
      slotId: rt.slot.id,
      slotName: rt.slot.name,
      tracker: rt.pipeline.getSplHistoryTracker(),
    }));
    this.postMessage({ type: 'spl-csv-exported', csv: formatSplHistoryCsv(slotTrackers) });
  }

  public ingestAudioChunk(channels: readonly Float32Array[]): void {
    if (this.inputMode === 'hardware' && !this.paused && channels.length > 0) {
      this.routeHardwareSamplesToSlots(channels, channels[0].length);
    }
  }

  public ingestMixerAudioChunk(channels: readonly Float32Array[]): void {
    if (
      this.inputMode === 'hardware' &&
      !this.paused &&
      this.useSeparateMixerRingBuffer &&
      this.mixerWatchScanner.getConfig().enabled &&
      channels.length > 0
    ) {
      this.mixerWatchScanner.writeHardwareSamples(
        channels,
        this.mixerChannelTapMap,
        channels[0].length,
        this.resolveMixerBusPhysicalChannel(),
      );
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.ringBuffer?.clear();
    this.mixerRingBuffer?.clear();
  }

  private resolveMixerBusPhysicalChannel(): number {
    const mw = this.mixerWatchScanner.getConfig();
    if (mw.patch.mixBusChannel === -2) {
      return this.useSeparateMixerRingBuffer ? -1 : this.globalReferenceChannel;
    }
    return mw.patch.mixBusChannel;
  }

  private routeHardwareSamplesToSlots(
    channels: readonly Float32Array[],
    sampleCount: number,
  ): void {
    const zeroSlice =
      this.zeroHwChannel.length >= sampleCount
        ? this.zeroHwChannel.subarray(0, sampleCount)
        : new Float32Array(sampleCount);

    routeHardwareAudioToSlots({
      slots: this.slots.values(),
      channels,
      sampleCount,
      zeroSlice,
      channelTapMap: this.channelTapMap,
      globalReferenceChannel: this.globalReferenceChannel,
      useSeparateMixerRingBuffer: this.useSeparateMixerRingBuffer,
      mixerChannelTapMap: this.mixerChannelTapMap,
      mixerBusChannel: this.resolveMixerBusPhysicalChannel(),
      mixerWatchScanner: this.mixerWatchScanner,
    });
  }

  private propagateSampleRate(nextSr: number): void {
    this.sampleRate = nextSr;
    this.generator.setSampleRate(nextSr);
    this.stageMixerSim.setSampleRate(nextSr);
    if (!this.useSeparateMixerRingBuffer) {
      this.mixerWatchScanner.setSampleRate(nextSr);
    }
    for (const rt of this.slots.values()) {
      rt.simulatorRig.setSampleRate(nextSr);
      rt.pipeline.updateConfig({ sampleRate: nextSr });
    }
  }

  public tick(dtSeconds: number, nowEpochMs: number = Date.now()): void {
    if (this.paused) return;
    const clampedDt = Math.max(0.005, Math.min(0.25, dtSeconds));

    try {
      this.ingestTickSamples();
      const { frames, channelLevelsDbFs, mixerOnlyFeedbackTracks } = evaluateWorkerTickFrames({
        slots: this.slots.values(),
        clampedDt,
        mixerWatchScanner: this.mixerWatchScanner,
      });

      if (frames.length > 0) {
        this.postMessage({
          type: 'measurement-frames',
          frames,
          mixerTelemetry: { channelLevelsDbFs, mixerOnlyFeedbackTracks },
        });
      }

      this.maybeEmitSplCheckpoints(nowEpochMs);
    } catch (err) {
      this.postMessage({
        type: 'worker-error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private ingestTickSamples(): void {
    if (this.inputMode === 'simulator') {
      this.generator.fillBuffer(this.simRefBuf, SIM_CHUNK_SIZE);
      let anySimFeedbackPreset = false;
      for (const rt of this.slots.values()) {
        rt.simulatorRig.processBlock(this.simRefBuf, this.simMeasBuf, SIM_CHUNK_SIZE);
        rt.pipeline.writeSamples(this.simMeasBuf, this.simRefBuf, SIM_CHUNK_SIZE);
        if ((rt.simulatorRig.getConfig().simulatedFeedbackRings?.length ?? 0) > 0) {
          anySimFeedbackPreset = true;
        }
      }
      const mwCfg = this.mixerWatchScanner.getConfig();
      if (mwCfg.enabled) {
        this.stageMixerSim.processBlock(SIM_CHUNK_SIZE, anySimFeedbackPreset);
        const busForSim =
          mwCfg.patch.mixBusChannel === -1
            ? undefined
            : this.stageMixerSim.busOut.subarray(0, SIM_CHUNK_SIZE);
        this.mixerWatchScanner.writeDirectChannelMap(
          this.stageMixerSim.channelMap,
          SIM_CHUNK_SIZE,
          busForSim,
        );
      }
      return;
    }

    if (this.ringBuffer) {
      let avail = this.ringBuffer.availableRead();
      while (avail > 0) {
        const toRead = Math.min(avail, HW_READ_CHUNK_SIZE);
        const readCount = this.ringBuffer.read(this.hwReadChannels, toRead);
        if (readCount <= 0) break;
        this.routeHardwareSamplesToSlots(this.hwReadChannels, readCount);
        avail -= readCount;
      }
    }
    if (
      this.useSeparateMixerRingBuffer &&
      this.mixerRingBuffer &&
      this.mixerWatchScanner.getConfig().enabled
    ) {
      let mAvail = this.mixerRingBuffer.availableRead();
      while (mAvail > 0) {
        const toRead = Math.min(mAvail, HW_READ_CHUNK_SIZE);
        const readCount = this.mixerRingBuffer.read(this.mixerHwReadChannels, toRead);
        if (readCount <= 0) break;
        this.mixerWatchScanner.writeHardwareSamples(
          this.mixerHwReadChannels,
          this.mixerChannelTapMap,
          readCount,
          this.resolveMixerBusPhysicalChannel(),
        );
        mAvail -= readCount;
      }
    }
  }

  private maybeEmitSplCheckpoints(nowEpochMs: number): void {
    this.ticksSinceCheckpoint++;
    if (this.ticksSinceCheckpoint < 250) return;
    this.ticksSinceCheckpoint = 0;
    const checkpoints = collectSplCheckpoints(this.slots.values(), nowEpochMs);
    if (checkpoints.length > 0) {
      this.postMessage({ type: 'spl-history-checkpoints', checkpoints });
    }
  }

  public handleMessage(msg: WorkerInboundMessage): void {
    try {
      dispatchWorkerInboundMessage(this, msg);
    } catch (err) {
      this.postMessage({
        type: 'worker-error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
