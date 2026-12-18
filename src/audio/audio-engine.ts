// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * AudioEngine & Multi-Slot DSP Worker Controller.
 *
 * Composes focused sub-APIs:
 *  - `engine.slots` (`AudioEngineSlotsService`): live measurement slot configs & DSP settings
 *  - `engine.capture` (`AudioEngineCaptureService`): hardware audio routing, generator & Mixer Watch
 *  - `engine.worker` (`AudioEngineWorkerService`): DSP worker telemetry, SPL history & subscriptions
 */

import { AudioEngineCaptureService } from './audio-engine-capture.js';
import { AudioEngineSlotsService } from './audio-engine-slots.js';
import { AudioEngineWorkerService } from './audio-engine-worker-service.js';

/** Coordinates the background DSP worker, live measurement slots, and dual-device audio capture. */
export class AudioEngine {
  public readonly slots: AudioEngineSlotsService;
  public readonly capture: AudioEngineCaptureService;
  public readonly worker: AudioEngineWorkerService;

  constructor() {
    this.worker = new AudioEngineWorkerService({
      getSlots: () => this.slots.getLiveSlots(),
      getPrimarySlotId: () => this.slots.getLiveSlot().id,
      onMeasurementConfigUpdated: (slotId, config) => {
        this.slots.replaceSlotConfigFromWorker(slotId, config);
      },
      onCalibrationLoaded: (slotId, label) => {
        this.slots.setCalibrationLabelFromWorker(slotId, label);
      },
    });

    this.slots = new AudioEngineSlotsService({
      sendToWorker: (msg) => this.worker.send(msg),
      onSlotsChanged: () => this.syncSlotsToRouterAndWorker(),
      onSlotRemoved: (slotId) => this.worker.deleteCachedFrame(slotId),
    });

    this.capture = new AudioEngineCaptureService({
      sendToWorker: (msg) => this.worker.send(msg),
      getPrimarySlot: () => this.slots.getLiveSlot(),
      getSlot: (slotId) => this.slots.getLiveSlot(slotId),
      updateSlot: (slotId, partial) => this.slots.updateLiveSlot(slotId, partial),
      updatePrimarySampleRate: (sampleRate, slotId) => {
        this.slots.updateMeasurementConfig({ sampleRate }, slotId);
      },
      collectActivePhysicalChannels: (mwCfg) => this.slots.collectActivePhysicalChannels(mwCfg),
      syncSlotsToRouterAndWorker: () => this.syncSlotsToRouterAndWorker(),
      getLatestMixerTelemetry: () => this.worker.getLatestMixerTelemetry(),
    });

    this.capture.initWorkerRingBuffers();
    this.syncSlotsToRouterAndWorker();
  }

  private syncSlotsToRouterAndWorker(): void {
    this.capture.syncPrimaryAndMixerRouting(
      this.slots.getLiveSlots(),
      this.slots.getGlobalReferenceChannel(),
      this.slots.getMeasurementConfig().sampleRate,
    );
    this.worker.emitCurrentFrames();
  }

  public dispose(): void {
    this.capture.dispose();
    this.worker.dispose();
  }
}
