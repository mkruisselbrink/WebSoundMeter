// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure, zero-DOM multi-slot DSP & 32-channel Mixer Watch worker runtime.
 *
 * Instantiated by `dsp.worker.ts` in production and directly by Vitest unit tests
 * without requiring Web Worker globals or timers.
 */

import {
  INTERNAL_LOOPBACK_SLOT_INDEX,
  MIXER_CAPTURE_TAP_SLOTS,
  type MultiChannelRingBuffer,
  TOTAL_RING_BUFFER_SLOTS,
} from '../audio/ring-buffer.js';
import { createDefaultMixerWatchSessionConfig } from '../domain/mixer-watch/model.js';
import {
  DEFAULT_MEASUREMENT_CONFIG,
  MeasurementPipeline,
  REFERENCE_CHANNEL_GLOBAL,
  resolveEffectiveReferenceChannel,
  splitMeasurementConfigPartial,
} from './analyzer-pipeline.js';
import {
  type DspWorkerDispatchContext,
  type LiveSlotRuntime,
  type WorkerPostMessageFn,
  dispatchWorkerInboundMessage,
} from './dsp-worker-message-router.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from './dsp-worker-protocol.js';
import { resolveFeedbackEvents } from './feedback-culprit-resolver.js';
import type { DetectedFeedbackTrack } from './feedback-detector.js';
import { MixerInputWatchScanner } from './mixer-watch-scanner.js';
import { SignalGenerator } from './signal-generator.js';
import { SimulatedStageMixerRig } from './simulated-stage-mixer-rig.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from './spl-history.js';
import { SyntheticAcousticRig } from './synthetic-rig.js';

export type { WorkerPostMessageFn } from './dsp-worker-message-router.js';

const SIM_CHUNK_SIZE = 2048;
const HW_READ_CHUNK_SIZE = 4096;

/** Multi-slot DSP and 32-channel Mixer Watch execution runtime used by the DSP worker and tests. */
export class DspWorkerRuntime implements DspWorkerDispatchContext {
  public sampleRate = 48000;
  public inputMode: InputSourceMode = 'simulator';
  public paused = false;
  public channelTapMap: Record<number, number> = { 0: 0, 1: 1 };
  public mixerChannelTapMap: Record<number, number> = {};
  public useSeparateMixerRingBuffer = false;
  public globalReferenceChannel = 1;
  public currentSplWindowSec: SplHistoryWindowSec = 900;
  private ticksSinceCheckpoint = 0;

  public readonly generator = new SignalGenerator(48000);
  public readonly mixerWatchScanner = new MixerInputWatchScanner(48000);
  public readonly stageMixerSim = new SimulatedStageMixerRig(48000);
  public ringBuffer: MultiChannelRingBuffer | null = null;
  public mixerRingBuffer: MultiChannelRingBuffer | null = null;
  public readonly slots = new Map<string, LiveSlotRuntime>();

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

  constructor(public readonly postMessage: WorkerPostMessageFn) {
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

  public getOrCreateSlotRuntime(slotId: string): LiveSlotRuntime {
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
  }

  public resolveMixerBusPhysicalChannel(): number {
    const mw = this.mixerWatchScanner.getConfig();
    if (mw.patch.mixBusChannel === -2) {
      return this.useSeparateMixerRingBuffer ? -1 : this.globalReferenceChannel;
    }
    return mw.patch.mixBusChannel;
  }

  public routeHardwareSamplesToSlots(channels: readonly Float32Array[], sampleCount: number): void {
    const zeroSlice =
      this.zeroHwChannel.length >= sampleCount
        ? this.zeroHwChannel.subarray(0, sampleCount)
        : new Float32Array(sampleCount);

    const loopbackSlotIdx = Math.min(
      INTERNAL_LOOPBACK_SLOT_INDEX,
      Math.max(0, channels.length - 1),
    );

    for (const rt of this.slots.values()) {
      const tapM = this.channelTapMap[rt.slot.measurementChannel];
      const bufM =
        tapM !== undefined && channels[tapM] ? channels[tapM].subarray(0, sampleCount) : zeroSlice;

      const effectiveRef = resolveEffectiveReferenceChannel(
        rt.slot.referenceChannel,
        this.globalReferenceChannel,
      );

      let bufR: Float32Array;
      if (effectiveRef < 0) {
        bufR = channels[loopbackSlotIdx]?.subarray(0, sampleCount) ?? zeroSlice;
      } else {
        const tapR = this.channelTapMap[effectiveRef];
        bufR =
          tapR !== undefined && channels[tapR]
            ? channels[tapR].subarray(0, sampleCount)
            : zeroSlice;
      }
      rt.pipeline.writeSamples(bufM, bufR, sampleCount);
    }

    if (!this.useSeparateMixerRingBuffer && this.mixerWatchScanner.getConfig().enabled) {
      this.mixerWatchScanner.writeHardwareSamples(
        channels,
        this.mixerChannelTapMap,
        sampleCount,
        this.resolveMixerBusPhysicalChannel(),
      );
    }
  }

  public propagateSampleRate(nextSr: number): void {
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

      const rawFrames = [];
      const slotTracksMap = new Map<string, readonly DetectedFeedbackTrack[]>();
      for (const rt of this.slots.values()) {
        const snapshot = rt.pipeline.computeTransform(clampedDt);
        const frame = {
          ...snapshot,
          id: rt.slot.id,
          name: rt.slot.name,
          color: rt.slot.color,
          visible: rt.slot.visible,
        };
        rawFrames.push(frame);
        slotTracksMap.set(frame.id, frame.feedbackTracks ?? []);
      }

      const mwCfg = this.mixerWatchScanner.getConfig();
      let mixerLevelsDbFs: Record<number, number> = {};
      let mixerOnlyFeedbackTracks: DetectedFeedbackTrack[] = [];
      let finalFrames = rawFrames;

      if (mwCfg.enabled) {
        const mixerRes = this.mixerWatchScanner.processTick(clampedDt);
        mixerLevelsDbFs = mixerRes.channelLevelsDbFs;
        const resolved = resolveFeedbackEvents({
          slotTracksBySlotId: slotTracksMap,
          mixerObservations: mixerRes.observations,
          tapMode: mwCfg.patch.tapMode,
          hasActiveMixBus: mixerRes.hasActiveMixBus,
          enabledWatchChannelCount: mixerRes.enabledChannelCount,
        });
        mixerOnlyFeedbackTracks = resolved.mixerOnlyTracks;
        finalFrames = rawFrames.map((f) => ({
          ...f,
          feedbackTracks: resolved.enrichedSlotTracksBySlotId.get(f.id) ?? f.feedbackTracks,
        }));
      }

      if (finalFrames.length > 0) {
        this.postMessage({
          type: 'measurement-frames',
          frames: finalFrames,
          mixerTelemetry: {
            channelLevelsDbFs: mixerLevelsDbFs,
            mixerOnlyFeedbackTracks,
          },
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
    const checkpoints: SplHistoryCheckpoint[] = [];
    for (const rt of this.slots.values()) {
      const tracker = rt.pipeline.getSplHistoryTracker();
      if (tracker.getTierBCount() > 0) {
        checkpoints.push(tracker.serializeCheckpoint(rt.slot.id, nowEpochMs));
      }
    }
    if (checkpoints.length > 0) {
      this.postMessage({
        type: 'spl-history-checkpoints',
        checkpoints,
      });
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
