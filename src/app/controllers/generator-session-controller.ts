// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Role-scoped controller managing the internal acoustic signal generator and
 * Show-mode hardware generator safety interlock (`implements GeneratorTarget`).
 */

import type { AudioEngine } from '../../audio/audio-engine.js';
import type { InputSourceMode, WorkspaceMode } from '../../domain/workspace/types.js';
import {
  DEFAULT_GENERATOR_CONFIG,
  type SignalGeneratorConfig,
} from '../../dsp/signal-generator.js';
import type { WorkspaceSessionSnapshot } from '../../persistence/workspace-session.js';
import type { GeneratorTarget } from '../../shared-ui/controller-contracts.js';

/** Host hooks consumed by `GeneratorSessionController`. */
export interface GeneratorSessionHost {
  readonly subscribe: (listener: () => void) => () => void;
  readonly notify: () => void;
  readonly getEngine: () => AudioEngine | null;
  readonly getAvailableOutputChannels: () => number;
  readonly persistState: (urlMode: 'push' | 'replace' | 'none') => void;
}

/** Manages internal test signal generator configuration, output channel, and Show-mode interlock. */
export class GeneratorSessionController implements GeneratorTarget {
  public generatorOutputChannel = -1;
  public genConfig: SignalGeneratorConfig = { ...DEFAULT_GENERATOR_CONFIG };

  constructor(private readonly host: GeneratorSessionHost) {}

  public subscribe(listener: () => void): () => void {
    return this.host.subscribe(listener);
  }

  public get availableOutputChannels(): number {
    return this.host.getAvailableOutputChannels();
  }

  public initFromSession(
    session: WorkspaceSessionSnapshot,
    engine: AudioEngine,
    workspaceMode: WorkspaceMode,
    audioInputMode: InputSourceMode,
  ): void {
    this.generatorOutputChannel = session.hardwareRouting.generatorOutputChannel;
    const safeGenConfig =
      workspaceMode === 'show' && audioInputMode === 'hardware'
        ? { ...session.genConfig, enabled: false }
        : session.genConfig;
    engine.capture.updateGeneratorConfig(safeGenConfig);
    engine.capture.setGeneratorOutputChannel(this.generatorOutputChannel);
    this.genConfig = { ...engine.capture.getGeneratorConfig() };
  }

  public enforceShowHardwareGeneratorInterlock(
    workspaceMode: WorkspaceMode,
    audioInputMode: InputSourceMode,
  ): void {
    if (workspaceMode === 'show' && audioInputMode === 'hardware' && this.genConfig.enabled) {
      this.updateGenerator({ enabled: false });
    }
  }

  public setGeneratorOutputChannel(outCh: number): void {
    this.generatorOutputChannel = outCh;
    this.host.getEngine()?.capture.setGeneratorOutputChannel(outCh);
    this.host.persistState('none');
    this.host.notify();
  }

  public updateGenerator(partial: Partial<SignalGeneratorConfig>): void {
    const engine = this.host.getEngine();
    if (!engine) return;
    engine.capture.updateGeneratorConfig(partial);
    this.genConfig = { ...engine.capture.getGeneratorConfig() };
    this.host.persistState('none');
    this.host.notify();
  }
}
