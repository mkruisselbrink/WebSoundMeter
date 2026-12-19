// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller managing live measurement slot configuration, metadata,
 * delay alignment, and averaging resets (`implements SlotSessionTarget`).
 */

import type { AudioEngine } from '../../audio/audio-engine.js';
import type { MeasurementPipelineConfig } from '../../domain/measurement/measurement-config.js';
import { type LiveMeasurementSlotConfig, isLiveSourceId } from '../../domain/sources/live-slot.js';
import type { SimulatorPresetId } from '../../domain/workspace/types.js';
import type { SlotSessionTarget } from '../../shared-ui/controller-contracts.js';
import type { SourceStore } from '../../state/source-store.js';
import type { WorkspaceLayoutController } from './workspace-layout-controller.js';

const EMPTY_LIVE_SLOTS: readonly LiveMeasurementSlotConfig[] = Object.freeze([]);

/** Host hooks consumed by `SlotSessionController`. */
export interface SlotSessionHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getEngine: () => AudioEngine | null;
  readonly getSourceStore: () => SourceStore;
  readonly getWorkspace: () => WorkspaceLayoutController;
  readonly getAvailableChannels: () => number;
  readonly getGlobalReferenceChannel: () => number;
  readonly isHardwareDisconnected: () => boolean;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
}

/** Manages live measurement slots, visibility, delay estimation, and averaging resets. */
export class SlotSessionController implements SlotSessionTarget {
  constructor(private readonly host: SlotSessionHost) {}

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public get availableChannels(): number {
    return this.host.getAvailableChannels();
  }

  public get globalReferenceChannel(): number {
    return this.host.getGlobalReferenceChannel();
  }

  public get isHardwareDisconnected(): boolean {
    return this.host.isHardwareDisconnected();
  }

  public getLiveSlots(): readonly LiveMeasurementSlotConfig[] {
    return this.host.getEngine()?.slots.getLiveSlots() ?? EMPTY_LIVE_SLOTS;
  }

  public getLiveSlot(slotId?: string): LiveMeasurementSlotConfig | null {
    const engine = this.host.getEngine();
    return engine ? engine.slots.getLiveSlot(slotId) : null;
  }

  public readonly addLiveSlot = (): void => {
    const engine = this.host.getEngine();
    if (!engine) return;
    const created = engine.slots.addLiveSlot();
    this.host.getSourceStore().selection.select(created.id);
    this.host.persistState('replace');
    this.host.notify();
  };

  public readonly removeLiveSlot = (slotId: string): void => {
    const engine = this.host.getEngine();
    if (!engine || engine.slots.getLiveSlots().length <= 1) return;
    engine.slots.removeLiveSlot(slotId);
    this.host.getSourceStore().removeLiveSource(slotId);
    this.host.persistState('replace');
    this.host.notify();
  };

  public setSimulatorPreset(presetId: SimulatorPresetId, slotId?: string): void {
    const engine = this.host.getEngine();
    if (!engine) return;
    engine.slots.setSimulatorPreset(presetId, slotId);
    this.host.notify();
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
    this.host.getEngine()?.slots.updateLiveSlot(slotId, partial);
    this.host.persistState(partial.simulatorPreset !== undefined ? 'push' : 'none');
    this.host.notify();
  }

  public toggleSourceVisibility(id: string, visible: boolean): void {
    if (isLiveSourceId(id)) {
      this.host.getEngine()?.slots.updateLiveSlot(id, { visible });
      this.host.persistState('none');
      this.host.notify();
      return;
    }
    this.host.getSourceStore().toggleVisibility(id, visible);
    this.host.persistState('none');
  }

  public updateMeasurementConfig(
    partial: Partial<MeasurementPipelineConfig>,
    slotId: string,
  ): void {
    this.host.getEngine()?.slots.updateMeasurementConfig(partial, slotId);
    this.host.persistState('none');
    this.host.notify();
  }

  public findAndApplyDelay(slotId?: string): void {
    const targetId = slotId ?? this.host.getSourceStore().selection.activeLiveId;
    this.host.getEngine()?.slots.findAndApplyDelay(targetId);
  }

  public resetAveraging(slotId?: string, includeSplInTuning = false): void {
    const targetId = slotId ?? this.host.getSourceStore().selection.activeLiveId;
    const engine = this.host.getEngine();
    engine?.slots.resetAveraging(targetId);
    if (includeSplInTuning && this.host.getWorkspace().workspaceMode !== 'show') {
      engine?.worker.resetSplHistory(targetId);
    }
  }

  public persistState(urlMode: 'push' | 'replace' | 'none'): void {
    this.host.persistState(urlMode);
  }
}
