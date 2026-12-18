// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Chart stack container custom element (`<wsm-chart-column>`) shared between
 * desktop workspaces and mobile Show Mode.
 */

import type { BiquadSpec } from 'stagebus/dsp';
import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../dsp/spl-history-types.js';
import type { SourceData } from '../domain/sources/source-data.js';
import type { PlotType } from './plot-types.js';
import { wsmChartColumnCss } from './wsm-chart-panel.css.js';
import './wsm-chart-panel.js';

@customElement('wsm-chart-column')
/**
 * Vertical stack of synchronized `<wsm-chart-panel>` elements.
 *
 * @fires chart-plot-type-change - Emitted when a child panel changes plot type (`detail: { idx, plotType }`).
 * @fires spl-window-change - Bubbled from `<wsm-chart-panel>` when the SPL history window changes.
 * @fires eq-band-drag - Bubbled from `<wsm-chart-panel>` while dragging an EQ band handle.
 * @fires eq-band-drag-end - Bubbled from `<wsm-chart-panel>` when an EQ band drag completes.
 */
export class WsmChartColumn extends LitElement {
  static styles = wsmChartColumnCss;

  @property({ attribute: false })
  public plotTypes: readonly PlotType[] = [];

  @property({ type: Boolean })
  public hidePlotTypeSelector = false;

  @property({ type: Boolean, reflect: true })
  public compact = false;

  @property({ attribute: false })
  public sources: SourceData[] = [];

  @property({ attribute: false })
  public extraFeedbackTracks: readonly DetectedFeedbackTrack[] = [];

  @property({ attribute: false })
  public eqBands: BiquadSpec[] | null = null;

  @property({ attribute: false })
  public splAlertThresholds: SplAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;

  protected render(): TemplateResult {
    return html`
      ${this.plotTypes.map(
        (pt, idx) => html`
          <wsm-chart-panel
            data-testid="chart-panel-${idx}"
            data-doc-region="chart-${idx}"
            .plotType=${pt}
            .hidePlotTypeSelector=${this.hidePlotTypeSelector}
            .sources=${this.sources}
            .extraFeedbackTracks=${this.extraFeedbackTracks}
            .eqBands=${this.eqBands}
            .splAlertThresholds=${this.splAlertThresholds}
            @plot-type-change=${(e: CustomEvent<{ plotType: PlotType }>) => {
              e.stopPropagation();
              this.dispatchEvent(
                new CustomEvent('chart-plot-type-change', {
                  detail: { idx, plotType: e.detail.plotType },
                  bubbles: true,
                  composed: true,
                }),
              );
            }}
          ></wsm-chart-panel>
        `,
      )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-chart-column': WsmChartColumn;
  }
}
