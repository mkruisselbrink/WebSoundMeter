// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar SPL meter readout pill, weighting/integration popover, and compliance metric evaluation.
 */

import { renderChevronDownSvg } from 'stagebus/ui/icons';
import { type PopoverParentRootLike, syncAnchoredPopoverToggle } from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import type { WorkspaceMode } from '../../domain/workspace/types.js';
import { DEFAULT_SPL_ALERT_THRESHOLDS, type SplAlertThresholds } from '../../dsp/spl-history.js';
import type {
  BroadbandLevelsSnapshot,
  MeterIntegrationTime,
  WeightingCurve,
} from '../../dsp/weighting-meters.js';
import type { SourceData } from '../../sources/source-data.js';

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

/** Silence-floor cutoff in dB below which SPL/Leq readouts display `—`. */
export const SILENCE_FLOOR_DB = -39.9;

/** Returns true when a dB level is absent or at/below the silence floor. */
export function isSilenceFloorDb(db: number): boolean {
  return !Number.isFinite(db) || db <= SILENCE_FLOOR_DB;
}

/** Formats a dB reading or returns `—` when disconnected or at the silence floor. */
export function formatSplReadout(db: number, disconnected = false): string {
  return disconnected || isSilenceFloorDb(db) ? '—' : db.toFixed(1);
}

const SHORT_TIME_LABELS: Record<MeterIntegrationTime, string> = {
  Fast: 'Fast',
  Slow: 'Slow',
  Impulse: 'Imp',
  Leq: 'Leq',
};

/** Evaluates the active SPL or rolling Leq metric in dB for threshold warning and limit checks. */
export function evaluateMonitoredMetricDb(
  levels: BroadbandLevelsSnapshot | undefined,
  thresholds: SplAlertThresholds,
  workspaceMode: WorkspaceMode | undefined = 'tuning',
  splWeighting: WeightingCurve = 'A',
  splTime: MeterIntegrationTime = 'Fast',
): number {
  if (!levels) return -40.0;
  if (workspaceMode !== 'show') {
    return levels.levelsDb[splWeighting][splTime];
  }
  const rolling = levels.rollingLeq;
  switch (thresholds.metric) {
    case 'LAeq15m':
      return rolling ? rolling.leq15m.A : levels.levelsDb.A.Leq;
    case 'LAeq60m':
      return rolling ? rolling.leq60m.A : levels.levelsDb.A.Leq;
    case 'LAeq5m':
      return rolling ? rolling.leq5m.A : levels.levelsDb.A.Leq;
    case 'LAeq1m':
      return rolling ? rolling.leq1m.A : levels.levelsDb.A.Leq;
    case 'LCeq1m':
      return rolling ? rolling.leq1m.C : levels.levelsDb.C.Leq;
    case 'LAF':
      return levels.levelsDb.A.Fast;
    case 'LZpeak':
      return rolling?.recentPeakDbZ ?? levels.peaksDb.Z;
  }
}

/** Renders the SPL meter frequency-weighting and integration-time configuration popover. */
export function renderSplConfigPopover(
  props: Pick<
    SplMeterGroupProps,
    'splWeighting' | 'splTime' | 'popoverRoot' | 'onSplWeightingChange' | 'onSplTimeChange'
  >,
): TemplateResult {
  return html`
    <div
      id="wsm-spl-popover"
      popover="auto"
      class="sbus-popover"
      data-doc-region="spl-popover"
      @toggle=${(ev: Event) => {
        if (props.popoverRoot) syncAnchoredPopoverToggle(ev, props.popoverRoot);
      }}
    >
      <div class="sbus-popover-title">SPL Meter Configuration</div>
      <div class="sbus-popover-grid">
        <div class="sbus-popover-row">
          <label for="wsm-select-spl-weighting">Frequency Weighting</label>
          <select
            id="wsm-select-spl-weighting"
            name="spl-weighting"
            aria-label="SPL Weighting"
            data-testid="select-spl-weighting"
            .value=${props.splWeighting}
            @change=${(e: Event) =>
              props.onSplWeightingChange((e.target as HTMLSelectElement).value as WeightingCurve)}
          >
            <option value="A" ?selected=${props.splWeighting === 'A'}>A-Weighting (dBA)</option>
            <option value="C" ?selected=${props.splWeighting === 'C'}>C-Weighting (dBC)</option>
            <option value="Z" ?selected=${props.splWeighting === 'Z'}>
              Z-Weighting / Flat (dBZ)
            </option>
          </select>
        </div>

        <div class="sbus-popover-row">
          <label for="wsm-select-spl-time">Integration Time</label>
          <select
            id="wsm-select-spl-time"
            name="spl-integration-time"
            aria-label="SPL Integration Time"
            .value=${props.splTime}
            @change=${(e: Event) =>
              props.onSplTimeChange((e.target as HTMLSelectElement).value as MeterIntegrationTime)}
          >
            <option value="Fast" ?selected=${props.splTime === 'Fast'}>Fast (125 ms)</option>
            <option value="Slow" ?selected=${props.splTime === 'Slow'}>Slow (1 s)</option>
            <option value="Impulse" ?selected=${props.splTime === 'Impulse'}>
              Impulse (35 ms)
            </option>
            <option value="Leq" ?selected=${props.splTime === 'Leq'}>Leq</option>
          </select>
        </div>
      </div>
    </div>
  `;
}

/** Renders the topbar SPL readout bar, compliance status badge, and settings popover. */
export function renderSplMeterGroup(props: SplMeterGroupProps): TemplateResult {
  const { levels } = props;
  const disconnected = Boolean(props.isHardwareDisconnected);
  const currentSpl = levels ? levels.levelsDb[props.splWeighting][props.splTime] : -40.0;
  const currentLeq = levels ? levels.levelsDb[props.splWeighting].Leq : -40.0;
  const currentPeak = levels ? levels.peaksDb[props.splWeighting] : -40.0;
  const rolling = levels?.rollingLeq;
  const thresholds = props.splAlertThresholds ?? DEFAULT_SPL_ALERT_THRESHOLDS;
  let monitoredDb = evaluateMonitoredMetricDb(
    levels,
    thresholds,
    props.workspaceMode,
    props.splWeighting,
    props.splTime,
  );

  // In Show mode, evaluate worst-case compliance across all visible live mics
  // so adding or selecting a quieter mic never hides an active WARN/LIMIT breach.
  let worstLevels = levels;
  let worstSourceName: string | null = null;
  if (props.workspaceMode === 'show' && props.allLiveSources && props.allLiveSources.length > 0) {
    for (const src of props.allLiveSources) {
      if (!src.visible || !src.levels) continue;
      const candidateDb = evaluateMonitoredMetricDb(
        src.levels,
        thresholds,
        'show',
        props.splWeighting,
        props.splTime,
      );
      if (candidateDb > monitoredDb) {
        monitoredDb = candidateDb;
        worstLevels = src.levels;
        worstSourceName = src.name;
      }
    }
  }

  const isLimit = !disconnected && thresholds.enabled && monitoredDb >= thresholds.limitDb;
  const isWarn =
    !disconnected && thresholds.enabled && !isLimit && monitoredDb >= thresholds.warningDb;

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

  const complianceRolling = worstLevels?.rollingLeq ?? rolling;
  const laeq1m = complianceRolling
    ? complianceRolling.leq1m.A
    : (worstLevels?.levelsDb.A.Leq ?? currentLeq);
  const laeq15m = complianceRolling
    ? complianceRolling.leq15m.A
    : (worstLevels?.levelsDb.A.Leq ?? currentLeq);
  const cMinusA = complianceRolling
    ? complianceRolling.cMinusALeq1mDb
    : worstLevels
      ? worstLevels.levelsDb.C.Leq - worstLevels.levelsDb.A.Leq
      : 0;
  const cMinusAText =
    disconnected || isSilenceFloorDb(laeq1m)
      ? '—'
      : `${cMinusA >= 0 ? '+' : ''}${cMinusA.toFixed(1)}dB`;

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
        data-popover-trigger="wsm-spl-popover"
        popovertarget="wsm-spl-popover"
        aria-label="SPL Weighting and Integration Time"
        aria-expanded="false"
        title="Change SPL Frequency Weighting (A/C/Z) & Integration Time"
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
      ${renderSplConfigPopover(props)}
    </div>
  `;
}
