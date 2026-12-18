// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Chart panel header toolbar custom element (`<wsm-chart-header>`) rendering
 * plot, RTA, coherence, feedback watch, SPL history controls, and axis zoom buttons.
 */

import type { CoherenceBlankingMode } from 'stagebus/charts';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { SplHistoryTraceMode, SplHistoryWindowSec } from '../dsp/spl-history.js';
import type { RtaDisplayMode } from './chart-scene-adapter.js';
import { PLOT_METADATA, type PlotType } from './plot-types.js';
import { wsmChartHeaderCss } from './wsm-chart-panel.css.js';

/** Preset coherence threshold values offered in the chart header selector. */
export const COHERENCE_THRESHOLD_PRESETS: readonly number[] = [0.2, 0.35, 0.5, 0.7, 0.85, 0.95];

@customElement('wsm-chart-header')
/**
 * Toolbar header and optional SPL legend for `<wsm-chart-panel>`.
 *
 * @fires plot-type-change - Emitted when the plot type `<select>` changes (`detail: { plotType }`).
 * @fires rta-mode-change - Emitted when RTA display mode changes (`detail: { mode }`).
 * @fires peak-hold-toggle - Emitted when RTA peak hold toggles (`detail: { enabled }`).
 * @fires coherence-mode-change - Emitted when coherence masking mode changes (`detail: { mode }`).
 * @fires coherence-threshold-change - Emitted when coherence threshold changes (`detail: { threshold }`).
 * @fires feedback-watch-toggle - Emitted when Feedback Watch overlay toggles (`detail: { enabled }`).
 * @fires spl-window-change - Emitted when SPL history window changes (`detail: { windowSec }`).
 * @fires spl-trace-mode-change - Emitted when SPL trace mode changes (`detail: { mode }`).
 * @fires spl-thresholds-toggle - Emitted when SPL limit lines toggle (`detail: { enabled }`).
 * @fires zoom-y - Emitted when Y+ or Y- zoom button is clicked (`detail: { factor }`).
 * @fires reset-zoom - Emitted when Reset zoom button is clicked.
 */
export class WsmChartHeader extends LitElement {
  static styles = wsmChartHeaderCss;

  @property({ type: String })
  public plotType: PlotType = 'magnitude';

  @property({ type: Boolean })
  public hidePlotTypeSelector = false;

  @property({ type: String })
  public rtaMode: RtaDisplayMode = 'bars-3';

  @property({ type: Boolean })
  public showPeakHold = true;

  @property({ type: String })
  public coherenceMode: CoherenceBlankingMode = 'alpha';

  @property({ type: Number })
  public coherenceThreshold = 0.35;

  @property({ type: Boolean })
  public showFeedbackWatch = true;

  @property({ type: Number })
  public splWindowSec: SplHistoryWindowSec = 900;

  @property({ type: String })
  public splTraceMode: SplHistoryTraceMode = 'compliance-15m';

  @property({ type: Boolean })
  public showSplThresholds = true;

  @property({ type: String })
  public splLegendColor = '#38bdf8';

  protected updated(changed: Map<string, unknown>): void {
    if (changed.has('splLegendColor')) {
      this.style.setProperty('--wsm-spl-legend-color', this.splLegendColor || '#38bdf8');
    }
  }

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private renderSplLegend(): TemplateResult {
    return html`
      <div class="spl-trace-legend" data-testid="spl-trace-legend" aria-label="SPL Trace Legend">
        ${
          this.splTraceMode === 'compliance-15m'
            ? html`
                <span class="spl-legend-item">
                  <span class="spl-legend-swatch thick"></span>LAeq15m
                </span>
                <span class="spl-legend-item">
                  <span class="spl-legend-swatch dashed"></span>LAeq1m
                </span>
                <span class="spl-legend-item">
                  <span class="spl-legend-swatch thin"></span>LAF
                </span>
                <span class="spl-legend-item">
                  <span class="spl-legend-swatch dotted"></span>Peak (LZpk)
                </span>
              `
            : this.splTraceMode === 'dba-fast-leq1m'
              ? html`
                  <span class="spl-legend-item">
                    <span class="spl-legend-swatch thick"></span>LAeq1m
                  </span>
                  <span class="spl-legend-item">
                    <span class="spl-legend-swatch thin"></span>LAF (Fast)
                  </span>
                `
              : this.splTraceMode === 'dba-dbc-leq1m'
                ? html`
                    <span class="spl-legend-item">
                      <span class="spl-legend-swatch thick"></span>dBA (LAeq1m)
                    </span>
                    <span class="spl-legend-item">
                      <span class="spl-legend-swatch dashed"></span>dBC (LCeq1m)
                    </span>
                  `
                : html`
                    <span class="spl-legend-item">
                      <span class="spl-legend-swatch thick"></span>LAeq15m (Per-Mic Color)
                    </span>
                  `
        }
      </div>
    `;
  }

  protected render(): TemplateResult {
    const meta = PLOT_METADATA[this.plotType];

    return html`
      <div class="chart-header">
        <div class="header-left">
          ${
            this.hidePlotTypeSelector
              ? nothing
              : html`
                  <select
                    name="chart-plot-type"
                    aria-label="Plot Type"
                    .value=${this.plotType}
                    @change=${(e: Event) =>
                      this.emit('plot-type-change', {
                        plotType: (e.target as HTMLSelectElement).value as PlotType,
                      })}
                  >
                    ${Object.values(PLOT_METADATA).map(
                      (m) =>
                        html`<option value=${m.type} ?selected=${m.type === this.plotType}>
                          ${m.label}
                        </option>`,
                    )}
                  </select>
                `
          }
          ${
            this.plotType === 'rta'
              ? html`
                  <select
                    name="chart-rta-mode"
                    aria-label="RTA Mode"
                    .value=${this.rtaMode}
                    @change=${(e: Event) =>
                      this.emit('rta-mode-change', {
                        mode: (e.target as HTMLSelectElement).value as RtaDisplayMode,
                      })}
                  >
                    <option value="bars-3" ?selected=${this.rtaMode === 'bars-3'}>
                      1/3 Oct Bars
                    </option>
                    <option value="bars-6" ?selected=${this.rtaMode === 'bars-6'}>
                      1/6 Oct Bars
                    </option>
                    <option value="bars-12" ?selected=${this.rtaMode === 'bars-12'}>
                      1/12 Oct Bars
                    </option>
                    <option value="line" ?selected=${this.rtaMode === 'line'}>
                      Narrowband Line
                    </option>
                  </select>
                  <label class="label-muted header-check">
                    <input
                      type="checkbox"
                      name="chart-rta-peak-hold"
                      .checked=${this.showPeakHold}
                      @change=${(e: Event) =>
                        this.emit('peak-hold-toggle', {
                          enabled: (e.target as HTMLInputElement).checked,
                        })}
                    />
                    Peak Hold
                  </label>
                `
              : nothing
          }
          ${
            this.plotType === 'magnitude' ||
            this.plotType === 'phase' ||
            this.plotType === 'group-delay'
              ? html`
                  <select
                    name="chart-coherence-mode"
                    aria-label="Coherence Masking Mode"
                    data-testid="select-coherence-mode"
                    title="Coherence masking mode: smooth opacity fade, hard level cutoff, or off"
                    .value=${this.coherenceMode}
                    @change=${(e: Event) =>
                      this.emit('coherence-mode-change', {
                        mode: (e.target as HTMLSelectElement).value as CoherenceBlankingMode,
                      })}
                  >
                    <option value="alpha" ?selected=${this.coherenceMode === 'alpha'}>
                      Coh: Alpha Fade
                    </option>
                    <option value="cutoff" ?selected=${this.coherenceMode === 'cutoff'}>
                      Coh: Hard Cutoff
                    </option>
                    <option value="off" ?selected=${this.coherenceMode === 'off'}>Coh: Off</option>
                  </select>
                  ${
                    this.coherenceMode !== 'off'
                      ? html`
                          <select
                            name="chart-coherence-threshold"
                            aria-label="Coherence Threshold"
                            data-testid="select-coherence-threshold"
                            title="Minimum coherence (γ²) threshold"
                            .value=${String(this.coherenceThreshold)}
                            @change=${(e: Event) =>
                              this.emit('coherence-threshold-change', {
                                threshold: Number((e.target as HTMLSelectElement).value),
                              })}
                          >
                            ${COHERENCE_THRESHOLD_PRESETS.map(
                              (thr) => html`
                                <option
                                  value=${String(thr)}
                                  ?selected=${Math.abs(this.coherenceThreshold - thr) < 1e-4}
                                >
                                  γ² ≥ ${Math.round(thr * 100)}%
                                </option>
                              `,
                            )}
                          </select>
                        `
                      : nothing
                  }
                `
              : nothing
          }
          ${
            this.plotType === 'rta' || this.plotType === 'magnitude'
              ? html`
                  <label
                    class="label-muted header-check"
                    title="Overlay detected acoustic feedback and ringing callout flags"
                  >
                    <input
                      type="checkbox"
                      name="chart-feedback-watch"
                      data-testid="toggle-feedback-watch"
                      .checked=${this.showFeedbackWatch}
                      @change=${(e: Event) =>
                        this.emit('feedback-watch-toggle', {
                          enabled: (e.target as HTMLInputElement).checked,
                        })}
                    />
                    FB Watch
                  </label>
                `
              : nothing
          }
          ${
            this.plotType === 'spl-history'
              ? html`
                  <select
                    name="chart-spl-window"
                    aria-label="SPL History Window"
                    data-testid="select-spl-window"
                    .value=${String(this.splWindowSec)}
                    @change=${(e: Event) =>
                      this.emit('spl-window-change', {
                        windowSec: Number(
                          (e.target as HTMLSelectElement).value,
                        ) as SplHistoryWindowSec,
                      })}
                  >
                    <option value="60" ?selected=${this.splWindowSec === 60}>1 min (4 Hz)</option>
                    <option value="300" ?selected=${this.splWindowSec === 300}>5 min (4 Hz)</option>
                    <option value="900" ?selected=${this.splWindowSec === 900}>15 min</option>
                    <option value="3600" ?selected=${this.splWindowSec === 3600}>60 min</option>
                    <option value="14400" ?selected=${this.splWindowSec === 14400}>4 hours</option>
                  </select>

                  <select
                    name="chart-spl-trace-mode"
                    aria-label="SPL Trace Mode"
                    data-testid="select-spl-trace-mode"
                    .value=${this.splTraceMode}
                    @change=${(e: Event) =>
                      this.emit('spl-trace-mode-change', {
                        mode: (e.target as HTMLSelectElement).value as SplHistoryTraceMode,
                      })}
                  >
                    <option
                      value="compliance-15m"
                      ?selected=${this.splTraceMode === 'compliance-15m'}
                    >
                      Compliance (15m / 1m / Pk)
                    </option>
                    <option
                      value="dba-fast-leq1m"
                      ?selected=${this.splTraceMode === 'dba-fast-leq1m'}
                    >
                      dBA (Fast + LAeq1m)
                    </option>
                    <option
                      value="dba-dbc-leq1m"
                      ?selected=${this.splTraceMode === 'dba-dbc-leq1m'}
                    >
                      dBA vs dBC (Leq1m)
                    </option>
                    <option value="multi-slot" ?selected=${this.splTraceMode === 'multi-slot'}>
                      Multi-Mic Comparison (LAeq15m)
                    </option>
                  </select>

                  <label class="label-muted header-check">
                    <input
                      type="checkbox"
                      name="chart-spl-thresholds"
                      data-testid="toggle-spl-thresholds"
                      .checked=${this.showSplThresholds}
                      @change=${(e: Event) =>
                        this.emit('spl-thresholds-toggle', {
                          enabled: (e.target as HTMLInputElement).checked,
                        })}
                    />
                    Limits
                  </label>
                `
              : nothing
          }
        </div>

        <div class="header-center">
          <span class="label-muted">Hover chart for cursor (${meta.xUnit} / ${meta.yUnit})</span>
        </div>

        <div class="header-right">
          <button
            type="button"
            title="Zoom In Y Axis"
            aria-label="Y+ Zoom In"
            @click=${() => this.emit('zoom-y', { factor: 0.75 })}
          >
            Y+
          </button>
          <button
            type="button"
            title="Zoom Out Y Axis"
            aria-label="Y− Zoom Out"
            @click=${() => this.emit('zoom-y', { factor: 1.333 })}
          >
            Y−
          </button>
          <button type="button" title="Reset Axis Range" @click=${() => this.emit('reset-zoom')}>
            Reset
          </button>
        </div>
      </div>
      ${this.plotType === 'spl-history' ? this.renderSplLegend() : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-chart-header': WsmChartHeader;
  }
}
