// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Workspace mode, chart layout presets, SPL meter preferences, and URL/session persistence
 * state controller for `<web-sound-meter-app>`.
 */

import type { MixerWatchSessionConfig } from '../../domain/mixer-watch/model.js';
import {
  type InputSourceMode,
  type LayoutPreset,
  type PlotType,
  type UrlViewState,
  type WorkspaceMode,
} from '../../domain/workspace/types.js';
import type { LiveMeasurementSlotConfig } from '../../dsp/dsp-worker-protocol.js';
import type { SignalGeneratorConfig } from '../../dsp/signal-generator.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../../dsp/spl-history.js';
import type { SimulatorPresetId } from '../../dsp/synthetic-rig.js';
import type { MeterIntegrationTime, WeightingCurve } from '../../dsp/weighting-meters.js';
import {
  type HardwareDeviceRoutingSnapshot,
  type WorkspaceSessionSnapshot,
  saveWorkspaceSession,
} from '../../persistence/workspace-session.js';
import { parseUrlViewState, plotsForLayoutPreset, syncBrowserUrlState } from '../url-state.js';

export type { LayoutPreset };

/** Reactive store managing workspace mode, layout presets, SPL preferences, and URL sync. */
export class WorkspaceLayoutController {
  workspaceMode: WorkspaceMode = 'tuning';
  layoutPreset: LayoutPreset = 'pa-triple';
  tuningLayoutPreset: LayoutPreset = 'pa-triple';
  showLayoutPreset: LayoutPreset = 'show-dual';
  chartPlotTypes: PlotType[] = ['magnitude', 'phase', 'impulse'];
  tuningChartPlotTypes: PlotType[] = ['magnitude', 'phase', 'impulse'];
  showChartPlotTypes: PlotType[] = ['rta', 'spl-history'];
  splAlertThresholds: SplAlertThresholds = { ...DEFAULT_SPL_ALERT_THRESHOLDS };
  splWeighting: WeightingCurve = 'A';
  splTime: MeterIntegrationTime = 'Fast';
  audioInputMode: InputSourceMode = 'simulator';
  tuningAdvancedOpen = false;
  revision = 0;

  private readonly listeners = new Set<() => void>();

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

  hydrateFromSessionAndUrl(session: WorkspaceSessionSnapshot, searchStr: string): UrlViewState {
    const initialUrl = parseUrlViewState(searchStr, {
      workspaceMode: session.workspaceMode,
      layoutPreset: session.layoutPreset,
      chartPlotTypes: session.chartPlotTypes,
      audioInputMode: session.audioInputMode,
      simulatorPreset: session.simulatorPreset,
      splWeighting: session.splWeighting,
      splTime: session.splTime,
      selectedSourceId: session.selectedSourceId,
    });

    this.workspaceMode = initialUrl.workspaceMode ?? session.workspaceMode ?? 'tuning';
    this.tuningLayoutPreset =
      session.layoutPreset === 'show-dual' || session.layoutPreset === 'show-triple'
        ? 'pa-triple'
        : session.layoutPreset;
    this.showLayoutPreset = 'show-dual';
    this.tuningChartPlotTypes = [...session.chartPlotTypes];
    this.showChartPlotTypes = [...(session.showChartPlotTypes ?? ['rta', 'spl-history'])];
    this.splAlertThresholds = {
      ...DEFAULT_SPL_ALERT_THRESHOLDS,
      ...session.splAlertThresholds,
    };

    const hasExplicitUrlPlots = searchStr.includes('plots=') || searchStr.includes('layout=');
    if (this.workspaceMode === 'show' && !hasExplicitUrlPlots) {
      this.layoutPreset = this.showLayoutPreset;
      this.chartPlotTypes = [...this.showChartPlotTypes];
    } else {
      this.layoutPreset = initialUrl.layoutPreset;
      this.chartPlotTypes = initialUrl.chartPlotTypes;
      if (this.workspaceMode === 'show') {
        this.showLayoutPreset = initialUrl.layoutPreset;
        this.showChartPlotTypes = [...initialUrl.chartPlotTypes];
      } else {
        this.tuningLayoutPreset = initialUrl.layoutPreset;
        this.tuningChartPlotTypes = [...initialUrl.chartPlotTypes];
      }
    }

    this.audioInputMode = initialUrl.audioInputMode;
    this.splWeighting = initialUrl.splWeighting;
    this.splTime = initialUrl.splTime;
    this.notify();

    return initialUrl;
  }

  switchWorkspaceMode(mode: WorkspaceMode): boolean {
    if (this.workspaceMode === mode) return false;
    if (this.workspaceMode === 'tuning') {
      this.tuningLayoutPreset = this.layoutPreset;
      this.tuningChartPlotTypes = [...this.chartPlotTypes];
    } else {
      this.showLayoutPreset = this.layoutPreset;
      this.showChartPlotTypes = [...this.chartPlotTypes];
    }

    this.workspaceMode = mode;
    if (mode === 'show') {
      this.layoutPreset = this.showLayoutPreset;
      this.chartPlotTypes = [...this.showChartPlotTypes];
    } else {
      this.layoutPreset = this.tuningLayoutPreset;
      this.chartPlotTypes = [...this.tuningChartPlotTypes];
    }
    this.notify();
    return true;
  }

  applyLayoutPreset(preset: LayoutPreset): void {
    this.layoutPreset = preset;
    this.chartPlotTypes = plotsForLayoutPreset(preset, this.chartPlotTypes[0]);
    if (this.workspaceMode === 'show') {
      this.showLayoutPreset = preset;
      this.showChartPlotTypes = [...this.chartPlotTypes];
    } else {
      this.tuningLayoutPreset = preset;
      this.tuningChartPlotTypes = [...this.chartPlotTypes];
    }
    this.notify();
  }

  updateChartPlotTypeAt(index: number, plotType: PlotType): void {
    const updated = [...this.chartPlotTypes];
    updated[index] = plotType;
    this.chartPlotTypes = updated;
    if (this.workspaceMode === 'show') {
      this.showChartPlotTypes = [...updated];
    } else {
      this.tuningChartPlotTypes = [...updated];
    }
    this.notify();
  }

  setSplWeighting(curve: WeightingCurve): void {
    if (this.splWeighting === curve) return;
    this.splWeighting = curve;
    this.notify();
  }

  setSplTime(time: MeterIntegrationTime): void {
    if (this.splTime === time) return;
    this.splTime = time;
    this.notify();
  }

  updateSplThresholds(partial: Partial<SplAlertThresholds>): void {
    this.splAlertThresholds = { ...this.splAlertThresholds, ...partial };
    this.notify();
  }

  setTuningAdvancedOpen(open: boolean): void {
    if (this.tuningAdvancedOpen === open) return;
    this.tuningAdvancedOpen = open;
    this.notify();
  }

  collapseTuningAdvancedIfOpen(): boolean {
    if (!this.tuningAdvancedOpen) return false;
    this.tuningAdvancedOpen = false;
    this.notify();
    return true;
  }

  buildUrlViewState(params: {
    readonly simulatorPreset: SimulatorPresetId;
    readonly selectedSourceId: string;
  }): UrlViewState {
    return {
      ...(this.workspaceMode === 'show' ? { workspaceMode: 'show' as const } : {}),
      layoutPreset: this.layoutPreset,
      chartPlotTypes: this.chartPlotTypes,
      audioInputMode: this.audioInputMode,
      simulatorPreset: params.simulatorPreset,
      splWeighting: this.splWeighting,
      splTime: this.splTime,
      selectedSourceId: params.selectedSourceId,
    };
  }

  persist(params: {
    readonly urlMode: 'push' | 'replace' | 'none';
    readonly simulatorPreset: SimulatorPresetId;
    readonly selectedSourceId: string;
    readonly liveSlots: LiveMeasurementSlotConfig[];
    readonly genConfig: SignalGeneratorConfig;
    readonly hardwareRouting: HardwareDeviceRoutingSnapshot;
    readonly mixerWatch?: MixerWatchSessionConfig;
  }): void {
    const viewState = this.buildUrlViewState({
      simulatorPreset: params.simulatorPreset,
      selectedSourceId: params.selectedSourceId,
    });
    if (params.urlMode !== 'none') {
      syncBrowserUrlState(viewState, params.urlMode);
    }
    saveWorkspaceSession({
      version: 1,
      ...viewState,
      workspaceMode: this.workspaceMode,
      chartPlotTypes: this.tuningChartPlotTypes,
      showChartPlotTypes: this.showChartPlotTypes,
      splAlertThresholds: this.splAlertThresholds,
      liveSlots: params.liveSlots,
      genConfig: {
        enabled: params.genConfig.enabled,
        type: params.genConfig.type,
        levelDbFs: params.genConfig.levelDbFs,
        sineFrequencyHz: params.genConfig.sineFrequencyHz,
      },
      hardwareRouting: params.hardwareRouting,
      ...(params.mixerWatch ? { mixerWatch: params.mixerWatch } : {}),
    });
  }
}
