// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar SPL meter readout pill, weighting/integration popover, and compliance
 * metric custom element (`<wsm-spl-meter>`).
 */

import { renderChevronDownSvg } from 'stagebus/ui/icons';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  evaluateShowComplianceSummary,
  isSilenceFloorDb,
} from '../../domain/spl/spl-compliance.js';
import type { SourceData } from '../../domain/sources/source-data.js';
import type { WorkspaceMode } from '../../domain/workspace/types.js';
import {
  DEFAULT_SPL_ALERT_THRESHOLDS,
  type SplAlertThresholds,
} from '../../dsp/spl-history-types.js';
import type {
  BroadbandLevelsSnapshot,
  MeterIntegrationTime,
  WeightingCurve,
} from '../../dsp/weighting-meters.js';
import { formatSignedDb, formatSplReadout } from '../../shared-ui/format.js';
import type { WsmSplConfigPopover } from '../../shared-ui/wsm-spl-config-popover.js';
import '../../shared-ui/wsm-spl-config-popover.js';
import { wsmTopbarGroupCss } from './wsm-topbar.css.js';

const SHORT_TIME_LABELS: Record<MeterIntegrationTime, string> = {
  Fast: 'Fast',
  Slow: 'Slow',
  Impulse: 'Imp',
  Leq: 'Leq',
};

@customElement('wsm-spl-meter')
/**
 * Topbar recessed broadband SPL readout and weighting/time popover (`<wsm-spl-meter>`).
 *
 * @fires spl-weighting-change - Propagated from `<wsm-spl-config-popover>`.
 * @fires spl-time-change - Propagated from `<wsm-spl-config-popover>`.
 */
export class WsmSplMeter extends LitElement {
  static styles = wsmTopbarGroupCss;

  @property({ type: String })
  public workspaceMode: WorkspaceMode = 'tuning';

  @property({ type: String })
  public splWeighting: WeightingCurve = 'A';

  @property({ type: String })
  public splTime: MeterIntegrationTime = 'Fast';

  @property({ attribute: false })
  public levels?: BroadbandLevelsSnapshot;

  @property({ attribute: false })
  public allLiveSources?: readonly SourceData[];

  @property({ attribute: false })
  public splAlertThresholds: SplAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;

  @property({ type: Boolean })
  public isHardwareDisconnected = false;

  protected render(): TemplateResult {
    const disconnected = this.isHardwareDisconnected;
    const thresholds = this.splAlertThresholds ?? DEFAULT_SPL_ALERT_THRESHOLDS;
    const summary = evaluateShowComplianceSummary({
      levels: this.levels,
      allLiveSources: this.allLiveSources,
      thresholds,
      workspaceMode: this.workspaceMode,
      splWeighting: this.splWeighting,
      splTime: this.splTime,
      isHardwareDisconnected: disconnected,
    });

    const {
      monitoredDb,
      worstSourceName,
      isLimit,
      isWarn,
      currentSpl,
      currentLeq,
      currentPeak,
      laeq1m,
      laeq15m,
      cMinusADb,
    } = summary;

    const alertClass = isLimit ? 'alert-limit' : isWarn ? 'alert-warn' : '';
    const badgeTitle =
      worstSourceName && (isLimit || isWarn)
        ? `Worst-case compliance: ${worstSourceName} (${monitoredDb.toFixed(1)} dB)`
        : nothing;
    const showStatusBadge = disconnected
      ? html`<span class="sbus-lcd-badge" data-testid="spl-status-badge">○ OFF</span>`
      : isLimit
        ? html`<span class="sbus-lcd-badge limit" data-testid="spl-status-badge" title=${badgeTitle}
            >◆ LIMIT</span
          >`
        : isWarn
          ? html`<span
              class="sbus-lcd-badge warn"
              data-testid="spl-status-badge"
              title=${badgeTitle}
              >▲ WARN</span
            >`
          : html`<span class="sbus-lcd-badge ok" data-testid="spl-status-badge">● OK</span>`;
    const cMinusAText =
      disconnected || isSilenceFloorDb(laeq1m) ? '—' : formatSignedDb(cMinusADb, 'dB');

    return html`
      <div
        class="sbus-lcd ${alertClass} ${disconnected ? 'disconnected' : ''}"
        data-testid="spl-meter-bar"
        role="group"
        aria-label="Broadband SPL Meter"
      >
        <button
          type="button"
          class="sbus-lcd-trigger"
          data-testid="btn-spl-popover"
          aria-label="SPL Weighting and Integration Time"
          aria-expanded="false"
          title="Change SPL Frequency Weighting (A/C/Z) & Integration Time"
          @click=${(e: Event) => {
            const btn = e.currentTarget as HTMLElement;
            const pop = this.renderRoot.querySelector(
              'wsm-spl-config-popover',
            ) as WsmSplConfigPopover | null;
            pop?.toggle(btn);
          }}
        >
          <span>dB${this.splWeighting}·${SHORT_TIME_LABELS[this.splTime]}</span>
          ${renderChevronDownSvg()}
        </button>

        <span class="sbus-lcd-primary" data-testid="spl-main-value"
          >${formatSplReadout(currentSpl, disconnected)} dB${this.splWeighting}</span
        >

        ${
          this.workspaceMode === 'show'
            ? html`
                <span class="sbus-lcd-sep sbus-hide-below-medium" aria-hidden="true"></span>
                <div class="spl-show-inline" data-testid="spl-show-compliance-metrics">
                  <span class="sbus-lcd-kv sbus-hide-below-full">
                    <span class="sbus-lcd-k">LAeq1m</span>
                    <span class="sbus-lcd-v wsm-lcd-v-5"
                      >${formatSplReadout(laeq1m, disconnected)}</span
                    >
                  </span>
                  <span class="sbus-lcd-kv sbus-hide-below-medium">
                    <span class="sbus-lcd-k">LAeq15</span>
                    <span class="sbus-lcd-v wsm-lcd-v-9"
                      >${formatSplReadout(laeq15m, disconnected)}/${thresholds.limitDb.toFixed(
                        0,
                      )}</span
                    >
                  </span>
                  <span class="sbus-lcd-kv sbus-hide-below-full">
                    <span class="sbus-lcd-k">LC−LA</span>
                    <span class="sbus-lcd-v wsm-lcd-v-7">${cMinusAText}</span>
                  </span>
                  <span class="sbus-lcd-kv sbus-hide-below-xlarge">
                    <span class="sbus-lcd-k">Pk</span>
                    <span class="sbus-lcd-v wsm-lcd-v-5"
                      >${formatSplReadout(currentPeak, disconnected)}</span
                    >
                  </span>
                  ${showStatusBadge}
                </div>
              `
            : html`
                <span class="sbus-lcd-sep sbus-hide-below-full" aria-hidden="true"></span>
                <span class="sbus-lcd-kv sbus-hide-below-full">
                  <span class="sbus-lcd-k">Leq</span>
                  <span class="sbus-lcd-v wsm-lcd-v-5"
                    >${formatSplReadout(currentLeq, disconnected)}</span
                  >
                </span>
                <span class="sbus-lcd-kv sbus-hide-below-full">
                  <span class="sbus-lcd-k">Pk</span>
                  <span class="sbus-lcd-v wsm-lcd-v-5"
                    >${formatSplReadout(currentPeak, disconnected)}</span
                  >
                </span>
              `
        }
        <wsm-spl-config-popover
          spl-weighting=${this.splWeighting}
          spl-time=${this.splTime}
        ></wsm-spl-config-popover>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-spl-meter': WsmSplMeter;
  }
}
