// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar SPL meter readout pill, weighting/integration popover, and compliance metric evaluation.
 */

import { renderChevronDownSvg } from 'stagebus/ui/icons';
import type { PopoverParentRootLike } from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import {
  evaluateShowComplianceSummary,
  isSilenceFloorDb,
} from '../../domain/spl/spl-compliance.js';
import type { WorkspaceMode } from '../../domain/workspace/types.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../../dsp/spl-history.js';
import type {
  BroadbandLevelsSnapshot,
  MeterIntegrationTime,
  WeightingCurve,
} from '../../dsp/weighting-meters.js';
import { formatSignedDb, formatSplReadout } from '../../shared-ui/format.js';
import type { WsmSplConfigPopover } from '../../shared-ui/wsm-spl-config-popover.js';
import '../../shared-ui/wsm-spl-config-popover.js';
import type { SourceData } from '../../domain/sources/source-data.js';

/** Props and callbacks for the topbar SPL meter readout and configuration popover. */
export interface SplMeterGroupProps {
  readonly workspaceMode?: WorkspaceMode;
  readonly splWeighting: WeightingCurve;
  readonly splTime: MeterIntegrationTime;
  readonly levels?: BroadbandLevelsSnapshot;
  readonly allLiveSources?: readonly SourceData[];
  readonly splAlertThresholds?: SplAlertThresholds;
  readonly isHardwareDisconnected?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onSplWeightingChange: (curve: WeightingCurve) => void;
  readonly onSplTimeChange: (time: MeterIntegrationTime) => void;
}

const SHORT_TIME_LABELS: Record<MeterIntegrationTime, string> = {
  Fast: 'Fast',
  Slow: 'Slow',
  Impulse: 'Imp',
  Leq: 'Leq',
};

/** Renders the topbar SPL readout bar, compliance status badge, and settings popover. */
export function renderSplMeterGroup(props: SplMeterGroupProps): TemplateResult {
  const disconnected = Boolean(props.isHardwareDisconnected);
  const thresholds = props.splAlertThresholds ?? DEFAULT_SPL_ALERT_THRESHOLDS;
  const summary = evaluateShowComplianceSummary({
    levels: props.levels,
    allLiveSources: props.allLiveSources,
    thresholds,
    workspaceMode: props.workspaceMode,
    splWeighting: props.splWeighting,
    splTime: props.splTime,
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
        ? html`<span class="sbus-lcd-badge warn" data-testid="spl-status-badge" title=${badgeTitle}
            >▲ WARN</span
          >`
        : html`<span class="sbus-lcd-badge ok" data-testid="spl-status-badge">● OK</span>`;
  const tuningAlertBadge = isLimit || isWarn ? showStatusBadge : nothing;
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
          const pop = btn.parentElement?.querySelector(
            'wsm-spl-config-popover',
          ) as WsmSplConfigPopover | null;
          pop?.toggle(btn);
        }}
      >
        <span>dB${props.splWeighting}·${SHORT_TIME_LABELS[props.splTime]}</span>
        ${renderChevronDownSvg()}
      </button>

      <span class="sbus-lcd-primary" data-testid="spl-main-value"
        >${formatSplReadout(currentSpl, disconnected)} dB${props.splWeighting}</span
      >

      ${
        props.workspaceMode === 'show'
          ? html`
              <span class="sbus-lcd-sep sbus-hide-below-medium" aria-hidden="true"></span>
              <div class="spl-show-inline" data-testid="spl-show-compliance-metrics">
                <span class="sbus-lcd-kv sbus-hide-below-full">
                  <span class="sbus-lcd-k">LAeq1m</span>
                  <span class="sbus-lcd-v" style="inline-size:5.2ch"
                    >${formatSplReadout(laeq1m, disconnected)}</span
                  >
                </span>
                <span class="sbus-lcd-kv sbus-hide-below-medium">
                  <span class="sbus-lcd-k">LAeq15</span>
                  <span class="sbus-lcd-v" style="inline-size:8.6ch"
                    >${formatSplReadout(laeq15m, disconnected)}/${thresholds.limitDb.toFixed(0)}</span
                  >
                </span>
                <span class="sbus-lcd-kv sbus-hide-below-full">
                  <span class="sbus-lcd-k">LC−LA</span>
                  <span class="sbus-lcd-v" style="inline-size:7.4ch">${cMinusAText}</span>
                </span>
                <span class="sbus-lcd-kv sbus-hide-below-xlarge">
                  <span class="sbus-lcd-k">Pk</span>
                  <span class="sbus-lcd-v" style="inline-size:5.2ch"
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
                <span class="sbus-lcd-v" style="inline-size:5.2ch"
                  >${formatSplReadout(currentLeq, disconnected)}</span
                >
              </span>
              <span class="sbus-lcd-kv sbus-hide-below-full">
                <span class="sbus-lcd-k">Pk</span>
                <span class="sbus-lcd-v" style="inline-size:5.2ch"
                  >${formatSplReadout(currentPeak, disconnected)}</span
                >
              </span>
              ${tuningAlertBadge}
            `
      }
      <wsm-spl-config-popover
        spl-weighting=${props.splWeighting}
        spl-time=${props.splTime}
        @spl-weighting-change=${(e: CustomEvent<{ weighting: WeightingCurve }>) =>
          props.onSplWeightingChange(e.detail.weighting)}
        @spl-time-change=${(e: CustomEvent<{ time: MeterIntegrationTime }>) =>
          props.onSplTimeChange(e.detail.time)}
      ></wsm-spl-config-popover>
    </div>
  `;
}
