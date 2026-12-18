// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure slot synchronization, configuration propagation, and snapshot emission helpers
 * shared by `DspWorkerRuntime`.
 */

import type { SourceData } from '../domain/sources/source-data.js';
import {
  MeasurementPipeline,
  type MeasurementPipelineConfig,
  resolveEffectiveReferenceChannel,
  splitMeasurementConfigPartial,
} from './analyzer-pipeline.js';
import type { LiveSlotRuntime } from './dsp-worker-message-router.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
  WorkerPostMessageFn,
} from './dsp-worker-protocol.js';
import { resolveFeedbackEvents } from './feedback-culprit-resolver.js';
import type { DetectedFeedbackTrack } from './feedback-detector.js';
import type { MixerInputWatchScanner } from './mixer-watch-scanner.js';
import { INTERNAL_LOOPBACK_SLOT_INDEX } from './ring-buffer.js';
import type { SplHistoryCheckpoint, SplHistoryWindowSec } from './spl-history-types.js';
import { SyntheticAcousticRig } from './synthetic-rig.js';

/** Synchronizes `slots` map in place with incoming live measurement slot configs. */
export function syncLiveSlotRuntimes(params: {
  readonly slots: Map<string, LiveSlotRuntime>;
  readonly incomingSlots: readonly LiveMeasurementSlotConfig[];
  readonly prevGlobalRef: number;
  readonly nextGlobalRef: number;
  readonly sampleRate: number;
  readonly inputMode: InputSourceMode;
  readonly currentSplWindowSec: SplHistoryWindowSec;
}): void {
  const {
    slots,
    incomingSlots,
    prevGlobalRef,
    nextGlobalRef,
    sampleRate,
    inputMode,
    currentSplWindowSec,
  } = params;

  const incomingIds = new Set(incomingSlots.map((s) => s.id));
  for (const existingId of Array.from(slots.keys())) {
    if (!incomingIds.has(existingId)) {
      slots.delete(existingId);
    }
  }

  for (const slotCfg of incomingSlots) {
    const existing = slots.get(slotCfg.id);
    if (existing) {
      const presetChanged = existing.slot.simulatorPreset !== slotCfg.simulatorPreset;
      const prevEffectiveRef = resolveEffectiveReferenceChannel(
        existing.slot.referenceChannel,
        prevGlobalRef,
      );
      const nextEffectiveRef = resolveEffectiveReferenceChannel(
        slotCfg.referenceChannel,
        nextGlobalRef,
      );
      const channelChanged =
        existing.slot.measurementChannel !== slotCfg.measurementChannel ||
        prevEffectiveRef !== nextEffectiveRef;
      existing.slot = slotCfg;
      existing.pipeline.updateConfig({
        ...slotCfg.config,
        sampleRate,
      });
      if (presetChanged) {
        existing.simulatorRig.setConfig(slotCfg.simulatorPreset);
        existing.pipeline.resetAveraging();
      } else if (channelChanged && inputMode === 'hardware') {
        existing.pipeline.resetAveraging();
      }
    } else {
      const pipeline = new MeasurementPipeline({
        ...slotCfg.config,
        sampleRate,
      });
      pipeline.setSplHistoryWindowSec(currentSplWindowSec);
      const simulatorRig = new SyntheticAcousticRig(sampleRate, slotCfg.simulatorPreset);
      slots.set(slotCfg.id, { slot: slotCfg, pipeline, simulatorRig });
    }
  }
}

/** Applies shared and per-slot config updates and emits typed `measurement-config-updated` events. */
export function applyMeasurementConfigUpdate(params: {
  readonly slots: Map<string, LiveSlotRuntime>;
  readonly getOrCreateSlotRuntime: (slotId: string) => LiveSlotRuntime;
  readonly postMessage: WorkerPostMessageFn;
  readonly slotId: string;
  readonly config: Partial<MeasurementPipelineConfig>;
}): void {
  const { slots, getOrCreateSlotRuntime, postMessage, slotId, config } = params;
  const { sharedPartial, perSlotPartial } = splitMeasurementConfigPartial(config);
  const hasShared = Object.keys(sharedPartial).length > 0;

  if (hasShared) {
    for (const item of slots.values()) {
      item.pipeline.updateConfig(sharedPartial);
      item.slot = { ...item.slot, config: item.pipeline.getConfig() };
    }
  }

  const rt = getOrCreateSlotRuntime(slotId);
  if (Object.keys(perSlotPartial).length > 0) {
    rt.pipeline.updateConfig(perSlotPartial);
    rt.slot = { ...rt.slot, config: rt.pipeline.getConfig() };
  }

  if (hasShared) {
    for (const item of slots.values()) {
      postMessage({
        type: 'measurement-config-updated',
        slotId: item.slot.id,
        config: item.pipeline.getConfig(),
      });
    }
  } else {
    postMessage({
      type: 'measurement-config-updated',
      slotId: rt.slot.id,
      config: rt.pipeline.getConfig(),
    });
  }
}

/** Maps runtime slots to their latest `SourceData` snapshots. */
export function buildSlotSnapshotFrames(slots: Iterable<LiveSlotRuntime>): SourceData[] {
  return Array.from(slots, (rt) => ({
    ...rt.pipeline.getSnapshot(),
    id: rt.slot.id,
    name: rt.slot.name,
    color: rt.slot.color,
    visible: rt.slot.visible,
  }));
}

/** Computes fresh transform snapshots including SPL history windows across all slots. */
export function buildSlotFramesWithSplHistory(
  slots: Iterable<LiveSlotRuntime>,
  windowSec: SplHistoryWindowSec,
  applyWindowToPipeline: boolean = false,
): SourceData[] {
  const frames: SourceData[] = [];
  for (const rt of slots) {
    if (applyWindowToPipeline) {
      rt.pipeline.setSplHistoryWindowSec(windowSec);
    }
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
  return frames;
}

/** Routes hardware multi-channel audio buffers into each slot's M/R inputs and shared mixer watch. */
export function routeHardwareAudioToSlots(params: {
  readonly slots: Iterable<LiveSlotRuntime>;
  readonly channels: readonly Float32Array[];
  readonly sampleCount: number;
  readonly zeroSlice: Float32Array;
  readonly channelTapMap: Readonly<Record<number, number>>;
  readonly globalReferenceChannel: number;
  readonly useSeparateMixerRingBuffer: boolean;
  readonly mixerChannelTapMap: Readonly<Record<number, number>>;
  readonly mixerBusChannel: number;
  readonly mixerWatchScanner: MixerInputWatchScanner;
}): void {
  const {
    slots,
    channels,
    sampleCount,
    zeroSlice,
    channelTapMap,
    globalReferenceChannel,
    useSeparateMixerRingBuffer,
    mixerChannelTapMap,
    mixerBusChannel,
    mixerWatchScanner,
  } = params;

  const loopbackSlotIdx = Math.min(INTERNAL_LOOPBACK_SLOT_INDEX, Math.max(0, channels.length - 1));
  for (const rt of slots) {
    const tapM = channelTapMap[rt.slot.measurementChannel];
    const bufM =
      tapM !== undefined && channels[tapM] ? channels[tapM].subarray(0, sampleCount) : zeroSlice;
    const effectiveRef = resolveEffectiveReferenceChannel(
      rt.slot.referenceChannel,
      globalReferenceChannel,
    );
    const bufR =
      effectiveRef < 0
        ? (channels[loopbackSlotIdx]?.subarray(0, sampleCount) ?? zeroSlice)
        : (() => {
            const tapR = channelTapMap[effectiveRef];
            return tapR !== undefined && channels[tapR]
              ? channels[tapR].subarray(0, sampleCount)
              : zeroSlice;
          })();
    rt.pipeline.writeSamples(bufM, bufR, sampleCount);
  }

  if (!useSeparateMixerRingBuffer && mixerWatchScanner.getConfig().enabled) {
    mixerWatchScanner.writeHardwareSamples(
      channels,
      mixerChannelTapMap,
      sampleCount,
      mixerBusChannel,
    );
  }
}

/** Computes one DSP tick across all slots and enriches feedback tracks with Mixer Watch culprits. */
export function evaluateWorkerTickFrames(params: {
  readonly slots: Iterable<LiveSlotRuntime>;
  readonly clampedDt: number;
  readonly mixerWatchScanner: MixerInputWatchScanner;
}): {
  readonly frames: SourceData[];
  readonly channelLevelsDbFs: Readonly<Record<number, number>>;
  readonly mixerOnlyFeedbackTracks: readonly DetectedFeedbackTrack[];
} {
  const { slots, clampedDt, mixerWatchScanner } = params;
  const rawFrames: SourceData[] = [];
  const slotTracksMap = new Map<string, readonly DetectedFeedbackTrack[]>();

  for (const rt of slots) {
    const snapshot = rt.pipeline.computeTransform(clampedDt);
    const frame: SourceData = {
      ...snapshot,
      id: rt.slot.id,
      name: rt.slot.name,
      color: rt.slot.color,
      visible: rt.slot.visible,
    };
    rawFrames.push(frame);
    slotTracksMap.set(frame.id, frame.feedbackTracks ?? []);
  }

  const mwCfg = mixerWatchScanner.getConfig();
  if (!mwCfg.enabled) {
    return { frames: rawFrames, channelLevelsDbFs: {}, mixerOnlyFeedbackTracks: [] };
  }

  const mixerRes = mixerWatchScanner.processTick(clampedDt);
  const resolved = resolveFeedbackEvents({
    slotTracksBySlotId: slotTracksMap,
    mixerObservations: mixerRes.observations,
    tapMode: mwCfg.patch.tapMode,
    hasActiveMixBus: mixerRes.hasActiveMixBus,
    enabledWatchChannelCount: mixerRes.enabledChannelCount,
  });
  return {
    frames: rawFrames.map((f) => ({
      ...f,
      feedbackTracks: resolved.enrichedSlotTracksBySlotId.get(f.id) ?? f.feedbackTracks,
    })),
    channelLevelsDbFs: mixerRes.channelLevelsDbFs,
    mixerOnlyFeedbackTracks: resolved.mixerOnlyTracks,
  };
}

/** Collects serializable Tier B SPL checkpoints from all slots with active history. */
export function collectSplCheckpoints(
  slots: Iterable<LiveSlotRuntime>,
  nowEpochMs: number,
): SplHistoryCheckpoint[] {
  const checkpoints: SplHistoryCheckpoint[] = [];
  for (const rt of slots) {
    const tracker = rt.pipeline.getSplHistoryTracker();
    if (tracker.getTierBCount() > 0) {
      checkpoints.push(tracker.serializeCheckpoint(rt.slot.id, nowEpochMs));
    }
  }
  return checkpoints;
}
