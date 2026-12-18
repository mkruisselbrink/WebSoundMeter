// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Inbound worker message dispatch and multi-slot synchronization helpers
 * shared by `DspWorkerRuntime`.
 */

import { parseCalibrationFile } from 'stagebus/acoustics';
import { MultiChannelRingBuffer } from './ring-buffer.js';
import {
  MeasurementPipeline,
  resolveEffectiveReferenceChannel,
  splitMeasurementConfigPartial,
} from './analyzer-pipeline.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerInboundMessage,
} from './dsp-worker-protocol.js';
import type { MixerInputWatchScanner } from './mixer-watch-scanner.js';
import type { SignalGenerator } from './signal-generator.js';
import type { SimulatedStageMixerRig } from './simulated-stage-mixer-rig.js';
import { formatSplHistoryCsv } from './spl-csv-export.js';
import type { SplHistoryWindowSec } from './spl-history-types.js';
import { SyntheticAcousticRig } from './synthetic-rig.js';

/** Runtime slot state owned by `DspWorkerRuntime`. */
export interface LiveSlotRuntime {
  slot: LiveMeasurementSlotConfig;
  pipeline: MeasurementPipeline;
  simulatorRig: SyntheticAcousticRig;
}

/** Outbound payload emitter callback. */
export type WorkerPostMessageFn = (msg: Record<string, unknown>) => void;

/** Mutable worker execution state exposed to the message router. */
export interface DspWorkerDispatchContext {
  sampleRate: number;
  inputMode: InputSourceMode;
  paused: boolean;
  channelTapMap: Record<number, number>;
  mixerChannelTapMap: Record<number, number>;
  useSeparateMixerRingBuffer: boolean;
  globalReferenceChannel: number;
  currentSplWindowSec: SplHistoryWindowSec;
  ringBuffer: MultiChannelRingBuffer | null;
  mixerRingBuffer: MultiChannelRingBuffer | null;
  readonly generator: SignalGenerator;
  readonly mixerWatchScanner: MixerInputWatchScanner;
  readonly stageMixerSim: SimulatedStageMixerRig;
  readonly slots: Map<string, LiveSlotRuntime>;
  readonly postMessage: WorkerPostMessageFn;
  propagateSampleRate(nextSr: number): void;
  getOrCreateSlotRuntime(slotId: string): LiveSlotRuntime;
  resolveMixerBusPhysicalChannel(): number;
  routeHardwareSamplesToSlots(channels: readonly Float32Array[], sampleCount: number): void;
}

/** Processes a single `WorkerInboundMessage` against `ctx`. */
export function dispatchWorkerInboundMessage(
  ctx: DspWorkerDispatchContext,
  msg: WorkerInboundMessage,
): void {
  switch (msg.type) {
    case 'init':
      ctx.propagateSampleRate(msg.sampleRate || 48000);
      if (msg.ringBufferStorage) {
        ctx.ringBuffer = new MultiChannelRingBuffer(msg.ringBufferStorage);
      }
      if (msg.mixerRingBufferStorage) {
        ctx.mixerRingBuffer = new MultiChannelRingBuffer(msg.mixerRingBufferStorage);
      }
      break;

    case 'set-input-mode':
      if (msg.mode === 'hardware') {
        ctx.ringBuffer?.clear();
        ctx.mixerRingBuffer?.clear();
      }
      ctx.inputMode = msg.mode;
      ctx.mixerWatchScanner.reset();
      ctx.stageMixerSim.reset();
      for (const rt of ctx.slots.values()) {
        rt.pipeline.resetAveraging();
      }
      break;

    case 'sync-live-slots':
      syncLiveSlotsMessage(ctx, msg);
      break;

    case 'sync-mixer-watch': {
      const nextSeparate = Boolean(msg.useSeparateRingBuffer);
      if (nextSeparate !== ctx.useSeparateMixerRingBuffer) {
        ctx.mixerRingBuffer?.clear();
        ctx.mixerWatchScanner.reset();
      }
      ctx.useSeparateMixerRingBuffer = nextSeparate;
      ctx.mixerChannelTapMap = { ...msg.channelTapMap };
      const targetSr =
        ctx.inputMode === 'simulator' ? ctx.sampleRate : msg.mixerSampleRate || ctx.sampleRate;
      ctx.mixerWatchScanner.setSampleRate(targetSr);
      ctx.mixerWatchScanner.updateConfig(msg.config);
      break;
    }

    case 'set-simulator-preset': {
      const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
      rt.simulatorRig.setConfig(msg.preset);
      if (typeof msg.preset === 'string') {
        rt.slot = { ...rt.slot, simulatorPreset: msg.preset };
      }
      rt.pipeline.resetAveraging();
      ctx.mixerWatchScanner.reset();
      ctx.postMessage({
        type: 'simulator-config-updated',
        slotId: rt.slot.id,
        config: rt.simulatorRig.getConfig(),
      });
      break;
    }

    case 'update-measurement-config':
      updateMeasurementConfigMessage(ctx, msg);
      break;

    case 'update-generator-config':
      ctx.generator.updateConfig(msg.config);
      break;

    case 'load-calibration': {
      const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
      const curve = parseCalibrationFile(msg.text, msg.name);
      rt.pipeline.setCalibrationCurve(curve);
      rt.pipeline.updateConfig({ calibrationEnabled: curve.points.length > 0 });
      rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
      ctx.postMessage({
        type: 'calibration-loaded',
        slotId: rt.slot.id,
        name: curve.name,
        pointCount: curve.points.length,
      });
      break;
    }

    case 'clear-calibration': {
      const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
      rt.pipeline.setCalibrationCurve(null);
      rt.pipeline.updateConfig({ calibrationEnabled: false });
      rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
      break;
    }

    case 'find-delay': {
      const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
      const est = rt.pipeline.findDelayNow();
      ctx.postMessage({
        type: 'delay-found',
        slotId: rt.slot.id,
        estimate: est,
      });
      break;
    }

    case 'apply-estimated-delay': {
      const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
      const est = rt.pipeline.findDelayNow();
      const roundedMs = Math.round(est.delayMs * 100) / 100;
      rt.pipeline.updateConfig({ delayMs: roundedMs });
      rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
      ctx.postMessage({
        type: 'measurement-config-updated',
        slotId: rt.slot.id,
        config: rt.pipeline.getConfig(),
      });
      break;
    }

    case 'reset-averaging':
      resetAveragingMessage(ctx, msg.slotId);
      break;

    case 'reset-spl-history':
      resetSplHistoryMessage(ctx, msg.slotId);
      break;

    case 'set-spl-history-window':
      setSplHistoryWindowMessage(ctx, msg.windowSec);
      break;

    case 'hydrate-spl-history':
      hydrateSplHistoryMessage(ctx, msg.checkpoints);
      break;

    case 'export-spl-csv': {
      const slotTrackers = Array.from(ctx.slots.values()).map((rt) => ({
        slotId: rt.slot.id,
        slotName: rt.slot.name,
        tracker: rt.pipeline.getSplHistoryTracker(),
      }));
      const csv = formatSplHistoryCsv(slotTrackers);
      ctx.postMessage({ type: 'spl-csv-exported', csv });
      break;
    }

    case 'audio-chunk':
      if (ctx.inputMode === 'hardware' && !ctx.paused && msg.channels.length > 0) {
        ctx.routeHardwareSamplesToSlots(msg.channels, msg.channels[0].length);
      }
      break;

    case 'mixer-audio-chunk':
      if (
        ctx.inputMode === 'hardware' &&
        !ctx.paused &&
        ctx.useSeparateMixerRingBuffer &&
        ctx.mixerWatchScanner.getConfig().enabled &&
        msg.channels.length > 0
      ) {
        ctx.mixerWatchScanner.writeHardwareSamples(
          msg.channels,
          ctx.mixerChannelTapMap,
          msg.channels[0].length,
          ctx.resolveMixerBusPhysicalChannel(),
        );
      }
      break;

    case 'pause':
      ctx.paused = msg.paused;
      ctx.ringBuffer?.clear();
      ctx.mixerRingBuffer?.clear();
      break;
  }
}

function syncLiveSlotsMessage(
  ctx: DspWorkerDispatchContext,
  msg: Extract<WorkerInboundMessage, { type: 'sync-live-slots' }>,
): void {
  ctx.channelTapMap = { ...msg.channelTapMap };
  if (!ctx.useSeparateMixerRingBuffer) {
    ctx.mixerChannelTapMap = { ...msg.channelTapMap };
  }
  const prevGlobalRef = ctx.globalReferenceChannel;
  if (typeof msg.globalReferenceChannel === 'number') {
    ctx.globalReferenceChannel = msg.globalReferenceChannel;
  }
  const incomingIds = new Set(msg.slots.map((s) => s.id));
  for (const existingId of Array.from(ctx.slots.keys())) {
    if (!incomingIds.has(existingId)) {
      ctx.slots.delete(existingId);
    }
  }
  for (const slotCfg of msg.slots) {
    const existing = ctx.slots.get(slotCfg.id);
    if (existing) {
      const presetChanged = existing.slot.simulatorPreset !== slotCfg.simulatorPreset;
      const prevEffectiveRef = resolveEffectiveReferenceChannel(
        existing.slot.referenceChannel,
        prevGlobalRef,
      );
      const nextEffectiveRef = resolveEffectiveReferenceChannel(
        slotCfg.referenceChannel,
        ctx.globalReferenceChannel,
      );
      const channelChanged =
        existing.slot.measurementChannel !== slotCfg.measurementChannel ||
        prevEffectiveRef !== nextEffectiveRef;
      existing.slot = slotCfg;
      existing.pipeline.updateConfig({
        ...slotCfg.config,
        sampleRate: ctx.sampleRate,
      });
      if (presetChanged) {
        existing.simulatorRig.setConfig(slotCfg.simulatorPreset);
        existing.pipeline.resetAveraging();
      } else if (channelChanged && ctx.inputMode === 'hardware') {
        existing.pipeline.resetAveraging();
      }
    } else {
      const pipeline = new MeasurementPipeline({
        ...slotCfg.config,
        sampleRate: ctx.sampleRate,
      });
      pipeline.setSplHistoryWindowSec(ctx.currentSplWindowSec);
      const simulatorRig = new SyntheticAcousticRig(ctx.sampleRate, slotCfg.simulatorPreset);
      ctx.slots.set(slotCfg.id, { slot: slotCfg, pipeline, simulatorRig });
    }
  }
}

function updateMeasurementConfigMessage(
  ctx: DspWorkerDispatchContext,
  msg: Extract<WorkerInboundMessage, { type: 'update-measurement-config' }>,
): void {
  if (msg.config.sampleRate !== undefined && msg.config.sampleRate !== ctx.sampleRate) {
    ctx.propagateSampleRate(msg.config.sampleRate);
  }
  const { sharedPartial, perSlotPartial } = splitMeasurementConfigPartial(msg.config);
  const hasShared = Object.keys(sharedPartial).length > 0;
  if (hasShared) {
    for (const item of ctx.slots.values()) {
      item.pipeline.updateConfig(sharedPartial);
      item.slot = { ...item.slot, config: item.pipeline.getConfig() };
    }
  }
  const rt = ctx.getOrCreateSlotRuntime(msg.slotId);
  if (Object.keys(perSlotPartial).length > 0) {
    rt.pipeline.updateConfig(perSlotPartial);
    rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
  }
  if (hasShared) {
    for (const item of ctx.slots.values()) {
      ctx.postMessage({
        type: 'measurement-config-updated',
        slotId: item.slot.id,
        config: item.pipeline.getConfig(),
      });
    }
  } else {
    ctx.postMessage({
      type: 'measurement-config-updated',
      slotId: rt.slot.id,
      config: rt.pipeline.getConfig(),
    });
  }
}

function resetAveragingMessage(ctx: DspWorkerDispatchContext, slotId?: string): void {
  if (slotId) {
    ctx.getOrCreateSlotRuntime(slotId).pipeline.resetAveraging();
  } else {
    for (const rt of ctx.slots.values()) {
      rt.pipeline.resetAveraging();
    }
    ctx.mixerWatchScanner.reset();
  }
  const frames = Array.from(ctx.slots.values()).map((rt) => ({
    ...rt.pipeline.getSnapshot(),
    id: rt.slot.id,
    name: rt.slot.name,
    color: rt.slot.color,
    visible: rt.slot.visible,
  }));
  if (frames.length > 0) {
    ctx.postMessage({
      type: 'measurement-frames',
      frames,
      mixerTelemetry: {
        channelLevelsDbFs: {},
        mixerOnlyFeedbackTracks: [],
      },
    });
  }
}

function resetSplHistoryMessage(ctx: DspWorkerDispatchContext, slotId?: string): void {
  if (slotId) {
    ctx.getOrCreateSlotRuntime(slotId).pipeline.resetSplHistory();
  } else {
    for (const rt of ctx.slots.values()) {
      rt.pipeline.resetSplHistory();
    }
  }
  const frames = Array.from(ctx.slots.values()).map((rt) => ({
    ...rt.pipeline.getSnapshot(),
    id: rt.slot.id,
    name: rt.slot.name,
    color: rt.slot.color,
    visible: rt.slot.visible,
  }));
  if (frames.length > 0) {
    ctx.postMessage({ type: 'measurement-frames', frames });
  }
}

function setSplHistoryWindowMessage(
  ctx: DspWorkerDispatchContext,
  windowSec: SplHistoryWindowSec,
): void {
  ctx.currentSplWindowSec = windowSec;
  const frames = [];
  for (const rt of ctx.slots.values()) {
    rt.pipeline.setSplHistoryWindowSec(windowSec);
    const snapshot = rt.pipeline.computeTransform(0.04);
    frames.push({
      ...snapshot,
      splHistory: rt.pipeline.getSplHistoryTracker().exportWindow(windowSec),
      id: rt.slot.id,
      name: rt.slot.name,
      color: rt.slot.color,
      visible: rt.slot.visible,
    });
  }
  if (frames.length > 0) {
    ctx.postMessage({ type: 'measurement-frames', frames });
  }
}

function hydrateSplHistoryMessage(
  ctx: DspWorkerDispatchContext,
  checkpoints: Extract<WorkerInboundMessage, { type: 'hydrate-spl-history' }>['checkpoints'],
): void {
  const frames = [];
  for (const cp of checkpoints) {
    const rt = ctx.slots.get(cp.id);
    if (rt) {
      rt.pipeline.getSplHistoryTracker().hydrateCheckpoint(cp);
    }
  }
  for (const rt of ctx.slots.values()) {
    const snapshot = rt.pipeline.computeTransform(0.04);
    frames.push({
      ...snapshot,
      splHistory: rt.pipeline.getSplHistoryTracker().exportWindow(ctx.currentSplWindowSec),
      id: rt.slot.id,
      name: rt.slot.name,
      color: rt.slot.color,
      visible: rt.slot.visible,
    });
  }
  if (frames.length > 0) {
    ctx.postMessage({ type: 'measurement-frames', frames });
  }
}
