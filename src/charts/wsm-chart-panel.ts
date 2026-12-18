// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Interactive Acoustic Chart Panel (`<wsm-chart-panel>` Lit 3 Web Component)
 * powered by `stagebus/charts`'s `SbusChartPanelBase`.
 */

import {
  SbusChartPanelBase,
  computeZoomedYRange,
  sbusChartPanelStyles,
  type ChartScene,
  type CoherenceBlankingMode,
  type CursorReadoutModel,
} from 'stagebus/charts';
import type { BiquadSpec } from 'stagebus/dsp';
import { css, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import {
  DEFAULT_SPL_ALERT_THRESHOLDS,
  type SplAlertThresholds,
  type SplHistoryTraceMode,
  type SplHistoryWindowSec,
} from '../dsp/spl-history.js';
import type { SourceData } from '../domain/sources/source-data.js';
import { PLOT_METADATA, type PlotType } from './plot-types.js';
import {
  buildWsmChartScene,
  buildWsmCursorReadoutModel,
  type RtaDisplayMode,
} from './chart-scene-adapter.js';
import { renderWsmChartHeader } from './wsm-chart-controls.js';

export type { RtaDisplayMode };

@customElement('wsm-chart-panel')
/** Interactive WebSoundMeter acoustic chart panel component backed by `SbusChartPanelBase`. */
export class ChartPanelElement extends SbusChartPanelBase {
  static styles = [
    sbusChartPanelStyles,
    css`
      :host {
        min-height: 190px;
        border-radius: 8px;
        container-type: inline-size;
      }

      .chart-header {
        min-height: 32px;
        height: auto;
        padding: 4px 8px;
        gap: 6px;
      }

      .header-left select {
        max-width: 100%;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .header-center {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }

      .header-center .label-muted {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .spl-trace-legend {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        padding: 3px 10px;
        background: var(--_sbus-bg-header, #0f172a);
        border-bottom: 1px solid var(--_sbus-border-subtle, #1e293b);
        font-family: var(--_sbus-font-mono, monospace);
        font-size: 10px;
        color: var(--_sbus-text-muted, #94a3b8);
      }

      .spl-legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
      }

      .spl-legend-swatch {
        display: inline-block;
        width: 16px;
        height: 0;
        border-top: 2px solid var(--wsm-spl-legend-color, #38bdf8);
      }

      .spl-legend-swatch.thick {
        border-top-width: 2.5px;
      }

      .spl-legend-swatch.dashed {
        border-top-style: dashed;
      }

      .spl-legend-swatch.dotted {
        border-top-style: dotted;
      }

      .spl-legend-swatch.thin {
        border-top-width: 1.5px;
        opacity: 0.72;
      }

      @container (max-width: 720px) {
        .header-center {
          display: none;
        }
      }

      @media (pointer: coarse) {
        .header-center {
          display: none;
        }
      }

      @container (max-width: 520px) {
        .chart-header {
          flex-wrap: wrap;
          row-gap: 4px;
          overflow-x: visible;
        }

        .header-left {
          display: contents;
        }

        .header-right {
          margin-left: auto;
          flex-shrink: 0;
        }
      }
    `,
  ];

  @property({ type: String })
  plotType: PlotType = 'magnitude';

  @property({ type: Boolean })
  hidePlotTypeSelector = false;

  @property({ attribute: false })
  sources: SourceData[] = [];

  @property({ attribute: false })
  extraFeedbackTracks: readonly DetectedFeedbackTrack[] = [];

  @property({ attribute: false })
  eqBands: BiquadSpec[] | null = null;

  @property({ type: String })
  coherenceMode: CoherenceBlankingMode = 'alpha';

  @property({ type: Boolean })
  get coherenceAlpha(): boolean {
    return this.coherenceMode !== 'off';
  }

  set coherenceAlpha(enabled: boolean) {
    this.coherenceMode = enabled
      ? this.coherenceMode === 'off'
        ? 'alpha'
        : this.coherenceMode
      : 'off';
  }

  @property({ type: Number })
  coherenceThreshold: number = 0.35;

  @property({ attribute: false })
  splAlertThresholds: SplAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;

  @state()
  private rtaMode: RtaDisplayMode = 'bars-3';

  @state()
  private showPeakHold: boolean = true;

  @state()
  private showFeedbackWatch: boolean = true;

  @state()
  private splWindowSec: SplHistoryWindowSec = 900;

  @state()
  private splTraceMode: SplHistoryTraceMode = 'compliance-15m';

  @state()
  private showSplThresholds: boolean = true;

  @state()
  private xMin: number = 20;

  @state()
  private xMax: number = 20000;

  @state()
  private yMin: number = -24;

  @state()
  private yMax: number = 24;

  connectedCallback(): void {
    super.connectedCallback();
    this.applyDefaultBoundsForPlot(this.plotType);
  }

  protected updated(changed: Map<string, unknown>): void {
    if (changed.has('plotType')) {
      this.applyDefaultBoundsForPlot(this.plotType);
    }
    super.updated(changed);
  }

  private applyDefaultBoundsForPlot(type: PlotType): void {
    const meta = PLOT_METADATA[type];
    this.xMin = type === 'spl-history' ? -this.splWindowSec : meta.defaultXMin;
    this.xMax = meta.defaultXMax;
    this.yMin = meta.defaultYMin;
    this.yMax = meta.defaultYMax;
    this.clearCursor();
  }

  private handlePlotTypeChange = (e: Event): void => {
    const nextType = (e.target as HTMLSelectElement).value as PlotType;
    this.plotType = nextType;
    this.dispatchEvent(
      new CustomEvent('plot-type-change', {
        detail: { plotType: nextType },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private resetZoom = (): void => {
    this.applyDefaultBoundsForPlot(this.plotType);
    this.requestChartRepaint();
  };

  private zoomY = (factor: number): void => {
    const next = computeZoomedYRange(this.yMin, this.yMax, factor);
    this.yMin = next.yMin;
    this.yMax = next.yMax;
  };

  protected buildChartScene(): ChartScene {
    return buildWsmChartScene({
      plotType: this.plotType,
      bounds: {
        xMin: this.xMin,
        xMax: this.xMax,
        yMin: this.yMin,
        yMax: this.yMax,
      },
      sources: this.sources,
      eqBands: this.eqBands,
      rtaMode: this.rtaMode,
      showPeakHold: this.showPeakHold,
      coherenceMode: this.coherenceMode,
      coherenceThreshold: this.coherenceThreshold,
      showFeedbackWatch: this.showFeedbackWatch,
      extraFeedbackTracks: this.extraFeedbackTracks,
      splTraceMode: this.splTraceMode,
      showSplThresholds: this.showSplThresholds,
      splAlertThresholds: this.splAlertThresholds,
    });
  }

  protected buildCursorReadout(domainX: number): CursorReadoutModel | null {
    return buildWsmCursorReadoutModel(this.plotType, domainX, this.sources);
  }

  protected renderHeader(): TemplateResult {
    const primarySplSource = this.sources.find((s) => s.visible && s.active);
    return renderWsmChartHeader({
      plotType: this.plotType,
      hidePlotTypeSelector: this.hidePlotTypeSelector,
      rtaMode: this.rtaMode,
      showPeakHold: this.showPeakHold,
      coherenceMode: this.coherenceMode,
      coherenceThreshold: this.coherenceThreshold,
      showFeedbackWatch: this.showFeedbackWatch,
      splWindowSec: this.splWindowSec,
      splTraceMode: this.splTraceMode,
      showSplThresholds: this.showSplThresholds,
      splLegendColor: primarySplSource?.color ?? '#38bdf8',
      onPlotTypeChange: this.handlePlotTypeChange,
      onRtaModeChange: (mode) => {
        this.rtaMode = mode;
        this.requestChartRepaint();
      },
      onTogglePeakHold: (enabled) => {
        this.showPeakHold = enabled;
        this.requestChartRepaint();
      },
      onCoherenceModeChange: (mode) => {
        this.coherenceMode = mode;
        this.requestChartRepaint();
      },
      onCoherenceThresholdChange: (threshold) => {
        this.coherenceThreshold = threshold;
        this.requestChartRepaint();
      },
      onToggleFeedbackWatch: (enabled) => {
        this.showFeedbackWatch = enabled;
        this.requestChartRepaint();
      },
      onSplWindowChange: (windowSec) => {
        this.splWindowSec = windowSec;
        this.xMin = -windowSec;
        this.xMax = 0;
        this.dispatchEvent(
          new CustomEvent('spl-window-change', {
            detail: { windowSec },
            bubbles: true,
            composed: true,
          }),
        );
        this.requestChartRepaint();
      },
      onSplTraceModeChange: (mode) => {
        this.splTraceMode = mode;
        this.requestChartRepaint();
      },
      onToggleSplThresholds: (enabled) => {
        this.showSplThresholds = enabled;
        this.requestChartRepaint();
      },
      onZoomY: this.zoomY,
      onResetZoom: this.resetZoom,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-chart-panel': ChartPanelElement;
  }
}
