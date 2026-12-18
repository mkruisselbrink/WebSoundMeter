// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-show-limits-card>` rendering Show Mode SPL compliance
 * thresholds, log reset confirmation, and CSV export controls.
 */

import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  DEFAULT_SPL_ALERT_THRESHOLDS,
  type SplAlertMetric,
  type SplAlertThresholds,
} from '../../dsp/spl-history-types.js';
import { wsmShowCardHostCss } from './wsm-show-sidebar.css.js';

@customElement('wsm-show-limits-card')
/**
 * Show Limits & Log card shared by `<wsm-show-sidebar>` and `<wsm-mobile-show-deck>`.
 *
 * @fires update-spl-thresholds - Emitted when metric, warningDb, or limitDb changes (`detail: { partial }`).
 * @fires reset-show-log - Emitted when Reset Log / Confirm Reset button is clicked.
 * @fires export-spl-csv - Emitted when CSV export button is clicked.
 */
export class WsmShowLimitsCard extends LitElement {
  static styles = wsmShowCardHostCss;

  @property({ attribute: false })
  public splAlertThresholds: SplAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;

  @property({ type: Boolean })
  public resetLogArmed = false;

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    return html`
      <div
        class="sbus-form-section card-show-limits"
        data-testid="card-show-limits-export"
        data-doc-region="show-limits"
      >
        <div class="sbus-form-section-title">
          <span>Show Limits & Log</span>
          <div class="show-limits-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-xs ${this.resetLogArmed ? 'sbus-btn-danger' : ''}"
              data-testid="btn-reset-show-log"
              title=${
                this.resetLogArmed
                  ? 'Click again to permanently clear 4-hour SPL history and IndexedDB checkpoint'
                  : 'Clear 4-hour SPL history and IndexedDB show checkpoint (requires second click to confirm)'
              }
              @click=${() => this.emit('reset-show-log')}
            >
              ${this.resetLogArmed ? 'Confirm Reset?' : 'Reset Log'}
            </button>
            <button
              type="button"
              class="sbus-btn sbus-btn-xs sbus-btn-primary"
              data-testid="btn-export-spl-csv"
              title="Download 1-second SPL & Rolling Leq CSV log"
              @click=${() => this.emit('export-spl-csv')}
            >
              CSV ⬇
            </button>
          </div>
        </div>

        <div class="sbus-xy-grid">
          <div class="sbus-mini-field full-width">
            <label for="wsm-spl-alert-metric">Compliance Alert Metric</label>
            <select
              id="wsm-spl-alert-metric"
              name="spl-alert-metric"
              aria-label="Compliance Alert Metric"
              data-testid="select-spl-alert-metric"
              .value=${this.splAlertThresholds.metric}
              @change=${(e: Event) =>
                this.emit('update-spl-thresholds', {
                  partial: {
                    metric: (e.target as HTMLSelectElement).value as SplAlertMetric,
                  },
                })}
            >
              <option value="LAeq15m">LAeq,15m (15-Minute Equivalent)</option>
              <option value="LAeq60m">LAeq,60m (1-Hour Statutory)</option>
              <option value="LAeq5m">LAeq,5m (5-Minute Equivalent)</option>
              <option value="LAeq1m">LAeq,1m (1-Minute Short-Term)</option>
              <option value="LAF">LAF (Fast A-Weighted)</option>
              <option value="LCeq1m">LCeq,1m (Low-End C-Weighted)</option>
              <option value="LZpeak">LZpeak (Unweighted Peak)</option>
            </select>
          </div>

          <div class="sbus-mini-field">
            <label for="wsm-spl-warn-db">▲ Warn Threshold (dB)</label>
            <input
              type="number"
              id="wsm-spl-warn-db"
              name="spl-warn-db"
              step="0.5"
              aria-label="SPL Warning Threshold dB"
              data-testid="input-spl-warn-db"
              .value=${String(this.splAlertThresholds.warningDb)}
              @change=${(e: Event) => {
                const val = parseFloat((e.target as HTMLInputElement).value);
                if (!Number.isNaN(val)) {
                  this.emit('update-spl-thresholds', { partial: { warningDb: val } });
                }
              }}
            />
          </div>

          <div class="sbus-mini-field">
            <label for="wsm-spl-limit-db">◆ Limit Threshold (dB)</label>
            <input
              type="number"
              id="wsm-spl-limit-db"
              name="spl-limit-db"
              step="0.5"
              aria-label="SPL Limit Threshold dB"
              data-testid="input-spl-limit-db"
              .value=${String(this.splAlertThresholds.limitDb)}
              @change=${(e: Event) => {
                const val = parseFloat((e.target as HTMLInputElement).value);
                if (!Number.isNaN(val)) {
                  this.emit('update-spl-thresholds', { partial: { limitDb: val } });
                }
              }}
            />
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-show-limits-card': WsmShowLimitsCard;
  }
}
