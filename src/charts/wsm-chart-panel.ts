// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Interactive Acoustic Chart Panel (`<wsm-chart-panel>` Lit 3 Web Component)
 * powered by `stagebus/charts`'s `SbusChartPanelBase`.
 */

import {
  SbusChartPanelBase,
  computeZoomedYRange,
  type ChartScene,
  type CoherenceBlankingMode,
  type CursorReadoutModel,
} from 'stagebus/charts';
import type { BiquadSpec } from 'stagebus/dsp';
import { html, type TemplateResult } from 'lit';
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
import './wsm-chart-header.js';
import { wsmChartPanelCss } from './wsm-chart-panel.css.js';

export type { RtaDisplayMode };

@customElement('wsm-chart-panel')
/**
 * Interactive WebSoundMeter acoustic chart panel component backed by `SbusChartPanelBase`.
 *
 * @fires plot-type-change - Bubbled from `<wsm-chart-header>` when the plot selector changes.
 * @fires spl-window-change - Bubbled from `<wsm-chart-header>` when the SPL window selector changes.
 */
export class ChartPanelElement extends SbusChartPanelBase {
  static styles = wsmChartPanelCss;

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
    return html`
      <wsm-chart-header
        .plotType=${this.plotType}
        .hidePlotTypeSelector=${this.hidePlotTypeSelector}
        .rtaMode=${this.rtaMode}
        .showPeakHold=${this.showPeakHold}
        .coherenceMode=${this.coherenceMode}
        .coherenceThreshold=${this.coherenceThreshold}
        .showFeedbackWatch=${this.showFeedbackWatch}
        .splWindowSec=${this.splWindowSec}
        .splTraceMode=${this.splTraceMode}
        .showSplThresholds=${this.showSplThresholds}
        .splLegendColor=${primarySplSource?.color ?? '#38bdf8'}
        @plot-type-change=${(e: CustomEvent<{ plotType: PlotType }>) => {
          this.plotType = e.detail.plotType;
        }}
        @rta-mode-change=${(e: CustomEvent<{ mode: RtaDisplayMode }>) => {
          this.rtaMode = e.detail.mode;
          this.requestChartRepaint();
        }}
        @peak-hold-toggle=${(e: CustomEvent<{ enabled: boolean }>) => {
          this.showPeakHold = e.detail.enabled;
          this.requestChartRepaint();
        }}
        @coherence-mode-change=${(e: CustomEvent<{ mode: CoherenceBlankingMode }>) => {
          this.coherenceMode = e.detail.mode;
          this.requestChartRepaint();
        }}
        @coherence-threshold-change=${(e: CustomEvent<{ threshold: number }>) => {
          this.coherenceThreshold = e.detail.threshold;
          this.requestChartRepaint();
        }}
        @feedback-watch-toggle=${(e: CustomEvent<{ enabled: boolean }>) => {
          this.showFeedbackWatch = e.detail.enabled;
          this.requestChartRepaint();
        }}
        @spl-window-change=${(e: CustomEvent<{ windowSec: SplHistoryWindowSec }>) => {
          this.splWindowSec = e.detail.windowSec;
          this.xMin = -e.detail.windowSec;
          this.xMax = 0;
          this.requestChartRepaint();
        }}
        @spl-trace-mode-change=${(e: CustomEvent<{ mode: SplHistoryTraceMode }>) => {
          this.splTraceMode = e.detail.mode;
          this.requestChartRepaint();
        }}
        @spl-thresholds-toggle=${(e: CustomEvent<{ enabled: boolean }>) => {
          this.showSplThresholds = e.detail.enabled;
          this.requestChartRepaint();
        }}
        @zoom-y=${(e: CustomEvent<{ factor: number }>) => this.zoomY(e.detail.factor)}
        @reset-zoom=${this.resetZoom}
      ></wsm-chart-header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-chart-panel': ChartPanelElement;
  }
}
