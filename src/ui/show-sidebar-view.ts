// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Live Show mode sidebar cards for microphone watch, feedback ring log, and SPL compliance limits.
 */

import type { PopoverParentRootLike } from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import { REFERENCE_CHANNEL_GLOBAL } from '../dsp/analyzer-pipeline.js';
import type { InputSourceMode, LiveMeasurementSlotConfig } from '../dsp/dsp-worker-protocol.js';
import type { DetectedFeedbackTrack, FeedbackSensitivityMode } from '../dsp/feedback-detector.js';
import type { SplAlertMetric, SplAlertThresholds } from '../dsp/spl-history.js';
import type { SimulatorPresetId } from '../dsp/synthetic-rig.js';
import { SIMULATOR_PRESETS } from '../dsp/synthetic-rig.js';
import type { WeightingCurve } from '../dsp/weighting-meters.js';
import type { SourceData } from '../sources/source-data.js';
import { renderSplCalibratorPopover } from './inspectors/calibration-inspector-section.js';
import { evaluateMonitoredMetricDb, isSilenceFloorDb } from './topbar/spl-meter-group.js';

/** Inline confirmation readout shown in Show Mode after applying a surgical Notch EQ cut. */
export interface NotchConfirmationNotice {
  readonly eqId: string;
  readonly summary: string;
}

/** Props and callbacks for rendering the Live Show mode sidebar cards. */
export interface ShowSidebarViewProps {
  readonly audioInputMode?: InputSourceMode;
  readonly availableChannels?: number;
  readonly globalReferenceChannel?: number;
  readonly splWeighting?: WeightingCurve;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly selectedSourceId?: string;
  readonly liveSlots: readonly LiveMeasurementSlotConfig[];
  readonly liveSources: readonly SourceData[];
  readonly feedbackRingLog: readonly DetectedFeedbackTrack[];
  readonly splAlertThresholds: SplAlertThresholds;
  readonly mixerWatchEnabled?: boolean;
  readonly mixerWatchChannelCount?: number;
  readonly resetLogArmed?: boolean;
  readonly lastNotchConfirmation?: NotchConfirmationNotice | null;
  readonly onViewEqInTuning?: (eqId: string) => void;
  readonly onDismissNotchConfirmation?: () => void;
  readonly onOpenMixerWatch?: () => void;
  readonly onAddLiveSource?: () => void;
  readonly onSelectSlot?: (slotId: string) => void;
  readonly onDeleteSlot?: (slotId: string) => void;
  readonly onToggleSlotVisibility: (slotId: string, visible: boolean) => void;
  readonly onUpdateSlotMeta?: (
    slotId: string,
    partial: Partial<
      Pick<
        LiveMeasurementSlotConfig,
        'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel'
      >
    >,
  ) => void;
  readonly onUpdateSlotConfig?: (
    slotId: string,
    partial: Partial<MeasurementPipelineConfig>,
  ) => void;
  readonly onSlotFeedbackModeChange: (slotId: string, mode: FeedbackSensitivityMode) => void;
  readonly onApplyFeedbackNotch: (track: DetectedFeedbackTrack) => void;
  readonly onClearFeedbackRingLog: () => void;
  readonly onUpdateSplThresholds: (partial: Partial<SplAlertThresholds>) => void;
  readonly onResetShowLog: () => void;
  readonly onExportSplCsv: () => void;
}

/** Renders the Live Mics & SPL Watch card showing all active live slots and calibration controls. */
export function renderLiveMicsWatchCard(props: ShowSidebarViewProps): TemplateResult {
  const sourceById = new Map<string, SourceData>();
  for (const src of props.liveSources) {
    sourceById.set(src.id, src);
  }
  const inputMode = props.audioInputMode ?? 'simulator';
  const availCh = Math.max(2, props.availableChannels ?? 2);
  const channelOptions = Array.from({ length: availCh }, (_, i) => i);
  const globalRefCh = props.globalReferenceChannel ?? 1;
  const globalRefLabel = globalRefCh < 0 ? 'Internal Gen' : `In Ch ${globalRefCh + 1}`;
  const canDeleteSlot = props.liveSlots.length > 1;

  return html`
    <div
      class="sbus-form-section card-live-mics"
      data-testid="card-live-mics-watch"
      data-doc-region="show-live-mics"
    >
      <div class="sbus-form-section-title">
        <span>Live Mics & SPL Watch (${props.liveSlots.length})</span>
        <div style="display:flex;align-items:center;gap:4px;">
          ${
            props.onOpenMixerWatch
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs ${props.mixerWatchEnabled ? 'sbus-btn-accent' : ''}"
                    data-testid="btn-open-mixer-watch"
                    title="Configure up to 32 watched mixer USB inputs & patch presets for culprit attribution"
                    @click=${props.onOpenMixerWatch}
                  >
                    ${
                      props.mixerWatchEnabled
                        ? `Mixer (${props.mixerWatchChannelCount ?? 0})`
                        : 'Mixer Watch'
                    }
                  </button>
                `
              : nothing
          }
          ${
            props.onAddLiveSource
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-show-add-meas"
                    title="Add Live Measurement Microphone"
                    @click=${props.onAddLiveSource}
                  >
                    + Mic
                  </button>
                `
              : nothing
          }
        </div>
      </div>

      <div class="show-mic-list">
        ${props.liveSlots.map((slot) => {
          const src = sourceById.get(slot.id);
          const levels = src?.levels;
          const laeq15 = levels?.rollingLeq?.leq15m.A ?? levels?.levelsDb.A.Leq ?? -40.0;
          const laf = levels?.levelsDb.A.Fast ?? -40.0;
          const monitoredSlotDb = evaluateMonitoredMetricDb(
            levels,
            props.splAlertThresholds,
            'show',
            props.splWeighting ?? 'A',
            'Fast',
          );
          const slotIsLimit =
            props.splAlertThresholds.enabled && monitoredSlotDb >= props.splAlertThresholds.limitDb;
          const slotIsWarn =
            props.splAlertThresholds.enabled &&
            !slotIsLimit &&
            monitoredSlotDb >= props.splAlertThresholds.warningDb;
          const isSilent = isSilenceFloorDb(laeq15) && isSilenceFloorDb(laf);
          const slotBadgeClass = slotIsLimit
            ? 'limit'
            : slotIsWarn
              ? 'warn'
              : isSilent
                ? 'silent'
                : '';
          const slotBadgePrefix = slotIsLimit ? '◆ ' : slotIsWarn ? '▲ ' : '';
          const laeq15Display = isSilenceFloorDb(laeq15) ? '—' : laeq15.toFixed(1);
          const laeq15Title = isSilenceFloorDb(laeq15) ? '—' : `${laeq15.toFixed(1)} dBA`;
          const lafTitle = isSilenceFloorDb(laf) ? '—' : `${laf.toFixed(1)} dBA`;
          const fbMode = slot.config.feedbackMode ?? 'foh-normal';
          const isSelected = props.selectedSourceId === slot.id;

          return html`
            <div
              class="show-mic-row ${isSelected ? 'selected' : ''}"
              data-testid="show-mic-${slot.id}"
              @click=${() => props.onSelectSlot?.(slot.id)}
            >
              <div class="show-mic-top">
                <div class="source-row-left">
                  <input
                    type="checkbox"
                    name="show-slot-visible-${slot.id}"
                    aria-label="Toggle visibility for ${slot.name}"
                    .checked=${src?.visible ?? slot.visible}
                    @click=${(e: Event) => e.stopPropagation()}
                    @change=${(e: Event) =>
                      props.onToggleSlotVisibility(slot.id, (e.target as HTMLInputElement).checked)}
                  />
                  <span class="source-color-dot" style="background:${slot.color}"></span>
                  <strong class="source-name" title=${slot.name}>${slot.name}</strong>
                </div>
                <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                  <span
                    class="show-mic-spl-badge ${slotBadgeClass}"
                    title="LAeq,15m: ${laeq15Title} · Fast: ${lafTitle}"
                  >
                    ${slotBadgePrefix}${laeq15Display} <small>Aeq15</small>
                  </span>
                  ${
                    canDeleteSlot && props.onDeleteSlot
                      ? html`
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-xs sbus-btn-danger"
                            title="Remove ${slot.name}"
                            @click=${(e: Event) => {
                              e.stopPropagation();
                              props.onDeleteSlot?.(slot.id);
                            }}
                          >
                            ×
                          </button>
                        `
                      : nothing
                  }
                </div>
              </div>

              ${
                inputMode === 'simulator'
                  ? html`
                      <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                        <span class="label-muted">Sim Rig:</span>
                        <select
                          name="show-sim-preset-${slot.id}"
                          aria-label="Simulator Rig Preset for ${slot.name}"
                          data-testid="select-show-sim-preset-${slot.id}"
                          style="flex:1;min-width:0;"
                          .value=${slot.simulatorPreset}
                          @change=${(e: Event) =>
                            props.onUpdateSlotMeta?.(slot.id, {
                              simulatorPreset: (e.target as HTMLSelectElement)
                                .value as SimulatorPresetId,
                            })}
                        >
                          ${Object.values(SIMULATOR_PRESETS).map(
                            (preset) =>
                              html`<option
                                value=${preset.id}
                                ?selected=${preset.id === slot.simulatorPreset}
                              >
                                ${preset.name}
                              </option>`,
                          )}
                        </select>
                      </div>
                    `
                  : html`
                      <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                        <span class="label-muted">In M / R:</span>
                        <div class="show-channel-selects">
                          <select
                            name="show-meas-ch-${slot.id}"
                            aria-label="Measurement Channel for ${slot.name}"
                            data-testid="select-show-meas-ch-${slot.id}"
                            title="Measurement Input Channel (M)"
                            .value=${String(slot.measurementChannel)}
                            @change=${(e: Event) =>
                              props.onUpdateSlotMeta?.(slot.id, {
                                measurementChannel: Number((e.target as HTMLSelectElement).value),
                              })}
                          >
                            ${channelOptions.map(
                              (ch) =>
                                html`<option
                                  value=${String(ch)}
                                  ?selected=${ch === slot.measurementChannel}
                                >
                                  M: Ch ${ch + 1}
                                </option>`,
                            )}
                          </select>
                          <select
                            name="show-ref-ch-${slot.id}"
                            aria-label="Reference Channel for ${slot.name}"
                            data-testid="select-show-ref-ch-${slot.id}"
                            title="Reference Input Channel (R)"
                            .value=${String(slot.referenceChannel)}
                            @change=${(e: Event) =>
                              props.onUpdateSlotMeta?.(slot.id, {
                                referenceChannel: Number((e.target as HTMLSelectElement).value),
                              })}
                          >
                            <option
                              value=${String(REFERENCE_CHANNEL_GLOBAL)}
                              ?selected=${slot.referenceChannel === REFERENCE_CHANNEL_GLOBAL}
                            >
                              R: Global (${globalRefLabel})
                            </option>
                            <option value="-1" ?selected=${slot.referenceChannel === -1}>
                              R: Loopback
                            </option>
                            ${channelOptions.map(
                              (ch) =>
                                html`<option
                                  value=${String(ch)}
                                  ?selected=${ch === slot.referenceChannel}
                                >
                                  R: Ch ${ch + 1}
                                </option>`,
                            )}
                          </select>
                        </div>
                      </div>
                    `
              }

              <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                <span class="label-muted" title="Digital Input Gain (dB) & 0 dBFS SPL Offset"
                  >Gain / Cal:</span
                >
                <div class="show-gain-cal-controls">
                  <label
                    class="show-mini-num"
                    title="Digital Input Gain (dB) — shifts RTA/TF & SPL"
                  >
                    <span>Gain</span>
                    <input
                      type="number"
                      name="show-gain-${slot.id}"
                      aria-label="Input Gain dB for ${slot.name}"
                      data-testid="input-show-gain-${slot.id}"
                      step="0.5"
                      .value=${String(slot.config.gainDb)}
                      @change=${(e: Event) => {
                        const v = parseFloat((e.target as HTMLInputElement).value);
                        if (Number.isFinite(v)) {
                          props.onUpdateSlotConfig?.(slot.id, { gainDb: v });
                        }
                      }}
                    />
                  </label>
                  <label
                    class="show-mini-num"
                    title="SPL Offset (dB SPL @ 0 dBFS) — shifts SPL & Leq only"
                  >
                    <span>0dBFS</span>
                    <input
                      type="number"
                      name="show-spl-offset-${slot.id}"
                      aria-label="SPL Offset dB for ${slot.name}"
                      data-testid="input-show-spl-offset-${slot.id}"
                      step="0.5"
                      .value=${String(slot.config.splOffsetDb)}
                      @change=${(e: Event) => {
                        const v = parseFloat((e.target as HTMLInputElement).value);
                        if (Number.isFinite(v)) {
                          props.onUpdateSlotConfig?.(slot.id, { splOffsetDb: v });
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs show-cal-btn"
                    data-testid="btn-show-cal-${slot.id}"
                    data-popover-trigger="show-cal-pop-${slot.id}"
                    popovertarget="show-cal-pop-${slot.id}"
                    aria-expanded="false"
                    title="Calibrate ${slot.name} to 94 / 114 dB pistonphone or reference SPL meter"
                  >
                    Cal…
                  </button>
                </div>
                ${renderSplCalibratorPopover({
                  popoverId: `show-cal-pop-${slot.id}`,
                  slotName: slot.name,
                  cfg: slot.config,
                  levels,
                  splWeighting: props.splWeighting,
                  popoverRoot: props.popoverRoot,
                  onUpdateConfig: (partial) => props.onUpdateSlotConfig?.(slot.id, partial),
                })}
              </div>

              <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                <span class="label-muted">FB Watch:</span>
                <select
                  name="show-fb-mode-${slot.id}"
                  aria-label="Feedback Watch Sensitivity for ${slot.name}"
                  data-testid="select-fb-mode-${slot.id}"
                  .value=${fbMode}
                  @change=${(e: Event) =>
                    props.onSlotFeedbackModeChange(
                      slot.id,
                      (e.target as HTMLSelectElement).value as FeedbackSensitivityMode,
                    )}
                >
                  <option value="foh-normal">FOH Normal</option>
                  <option value="monitor-sensitive">Monitor / Wedge Sensitive</option>
                  <option value="custom">Custom</option>
                  <option value="off">Off</option>
                </select>
              </div>
            </div>
          `;
        })}
      </div>
    </div>
  `;
}

/** Renders the Feedback Ring Log card listing detected ringing frequencies and notch actions. */
export function renderFeedbackRingLogCard(
  props: Pick<
    ShowSidebarViewProps,
    | 'feedbackRingLog'
    | 'lastNotchConfirmation'
    | 'onViewEqInTuning'
    | 'onDismissNotchConfirmation'
    | 'onApplyFeedbackNotch'
    | 'onClearFeedbackRingLog'
  >,
): TemplateResult {
  return html`
    <div
      class="sbus-form-section card-ring-log"
      data-testid="card-feedback-ring-log"
      data-doc-region="show-ring-log"
    >
      <div class="sbus-form-section-title">
        <span>Feedback Ring Log (${props.feedbackRingLog.length})</span>
        <button
          type="button"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-clear-ring-log"
          ?disabled=${props.feedbackRingLog.length === 0}
          @click=${props.onClearFeedbackRingLog}
        >
          Clear
        </button>
      </div>

      ${
        props.lastNotchConfirmation
          ? html`
              <div
                class="notch-confirm-banner"
                role="status"
                aria-live="polite"
                data-testid="notch-confirm-banner"
              >
                <span>${props.lastNotchConfirmation.summary}</span>
                <span class="notch-confirm-actions">
                  ${
                    props.onViewEqInTuning
                      ? html`
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-xs"
                            @click=${() =>
                              props.onViewEqInTuning?.(props.lastNotchConfirmation!.eqId)}
                          >
                            Tuning →
                          </button>
                        `
                      : nothing
                  }
                  ${
                    props.onDismissNotchConfirmation
                      ? html`
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-xs"
                            aria-label="Dismiss notch confirmation"
                            @click=${props.onDismissNotchConfirmation}
                          >
                            ×
                          </button>
                        `
                      : nothing
                  }
                </span>
              </div>
            `
          : nothing
      }
      ${
        props.feedbackRingLog.length === 0
          ? html`
              <div class="empty-ring-log" data-testid="empty-ring-log">
                No acoustic feedback or narrowband ringing detected.
              </div>
            `
          : html`
              <div class="ring-log-list" data-testid="ring-log-list">
                ${props.feedbackRingLog.map((track) => {
                  const icon =
                    track.state === 'feedback' ? '◆' : track.state === 'ringing' ? '▲' : '●';
                  const badgeClass =
                    track.state === 'feedback'
                      ? 'crit'
                      : track.state === 'ringing'
                        ? 'warn'
                        : 'hold';
                  const freqLabel =
                    track.frequencyHz >= 1000
                      ? `${(track.frequencyHz / 1000).toFixed(2)} kHz`
                      : `${Math.round(track.frequencyHz)} Hz`;

                  const culprit = track.culprit;
                  const loopLabel =
                    track.loopLocation === 'in-mix'
                      ? 'In Mix'
                      : track.loopLocation === 'stage-only'
                        ? 'Stage Only'
                        : null;

                  return html`
                    <div class="ring-log-row" data-testid="ring-log-item-${track.id}">
                      <div class="ring-log-main">
                        <span class="ring-severity-badge ${badgeClass}">${icon}</span>
                        <div style="min-width:0;">
                          <div class="ring-freq-title">
                            <strong>${freqLabel}</strong>
                            <span class="ring-iso-tag">ISO ${track.isoBandLabel}</span>
                            ${
                              loopLabel
                                ? html`<span class="ring-loop-tag">${loopLabel}</span>`
                                : nothing
                            }
                          </div>
                          ${
                            culprit
                              ? html`
                                  <div class="ring-culprit-line">
                                    <span class="ring-culprit-pill">
                                      Culprit: ${culprit.channelName} · Ch
                                      ${culprit.channelIndex + 1} (${culprit.confidencePct}%)
                                    </span>
                                    ${
                                      culprit.runnerUpLabel
                                        ? html`<span class="ring-runner-up">
                                            also ${culprit.runnerUpLabel}
                                          </span>`
                                        : nothing
                                    }
                                  </div>
                                `
                              : nothing
                          }
                          <div class="ring-meta-line">
                            <span>${track.musicalNote}</span>
                            <span>• +${track.prominenceDb.toFixed(1)} dB</span>
                            <span>• Q≈${Math.round(track.estimatedQ)}</span>
                          </div>
                          <div class="ring-source-line" style="color:${track.slotColor}">
                            • ${track.slotName}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        class="sbus-btn sbus-btn-xs btn-notch-eq"
                        data-testid="btn-notch-eq-${track.id}"
                        title="Insert or deepen surgical peaking notch in Virtual EQ for ${track.notchTargetLabel ?? track.slotName}"
                        @click=${() => props.onApplyFeedbackNotch(track)}
                      >
                        Notch EQ
                      </button>
                    </div>
                  `;
                })}
              </div>
            `
      }
    </div>
  `;
}

/** Renders the Show Limits & Log card for SPL compliance thresholds and CSV export. */
export function renderShowLimitsExportCard(
  props: Pick<
    ShowSidebarViewProps,
    | 'splAlertThresholds'
    | 'resetLogArmed'
    | 'onUpdateSplThresholds'
    | 'onResetShowLog'
    | 'onExportSplCsv'
  >,
): TemplateResult {
  return html`
    <div
      class="sbus-form-section card-show-limits"
      data-testid="card-show-limits-export"
      data-doc-region="show-limits"
    >
      <div class="sbus-form-section-title">
        <span>Show Limits & Log</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <button
            type="button"
            class="sbus-btn sbus-btn-xs ${props.resetLogArmed ? 'sbus-btn-danger' : ''}"
            data-testid="btn-reset-show-log"
            title=${
              props.resetLogArmed
                ? 'Click again to permanently clear 4-hour SPL history and IndexedDB checkpoint'
                : 'Clear 4-hour SPL history and IndexedDB show checkpoint (requires second click to confirm)'
            }
            @click=${props.onResetShowLog}
          >
            ${props.resetLogArmed ? 'Confirm Reset?' : 'Reset Log'}
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs sbus-btn-primary"
            data-testid="btn-export-spl-csv"
            title="Download 1-second SPL & Rolling Leq CSV log"
            @click=${props.onExportSplCsv}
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
            .value=${props.splAlertThresholds.metric}
            @change=${(e: Event) =>
              props.onUpdateSplThresholds({
                metric: (e.target as HTMLSelectElement).value as SplAlertMetric,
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
            .value=${String(props.splAlertThresholds.warningDb)}
            @change=${(e: Event) => {
              const val = parseFloat((e.target as HTMLInputElement).value);
              if (!Number.isNaN(val)) {
                props.onUpdateSplThresholds({ warningDb: val });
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
            .value=${String(props.splAlertThresholds.limitDb)}
            @change=${(e: Event) => {
              const val = parseFloat((e.target as HTMLInputElement).value);
              if (!Number.isNaN(val)) {
                props.onUpdateSplThresholds({ limitDb: val });
              }
            }}
          />
        </div>
      </div>
    </div>
  `;
}

/** Renders the desktop/tablet Live Show sidebar composing mics, ring log, and SPL limit cards. */
export function renderShowSidebar(props: ShowSidebarViewProps): TemplateResult {
  return html`
    <aside class="sidebar show-sidebar" data-testid="show-sidebar" data-doc-region="show-sidebar">
      ${renderLiveMicsWatchCard(props)} ${renderFeedbackRingLogCard(props)}
      ${renderShowLimitsExportCard(props)}
    </aside>
  `;
}
