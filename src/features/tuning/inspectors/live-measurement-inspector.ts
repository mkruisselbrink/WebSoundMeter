// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector for Live Measurement slots (routing, delay finder, gain/polarity,
 * feedback watch mode, mic calibration, and collapsible FFT/averaging settings).
 */

import { renderChevronDownSvg } from 'stagebus/ui/icons';
import { type PopoverParentRootLike } from 'stagebus/ui/popover';
import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';
import type { MeasurementPipelineConfig } from '../../../dsp/analyzer-pipeline.js';
import type { DelayEstimate } from '../../../dsp/deconvolution.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
} from '../../../dsp/dsp-worker-protocol.js';
import type {
  FeedbackReferenceMode,
  FeedbackSensitivityMode,
} from '../../../dsp/feedback-detector.js';
import type { SimulatorPresetId } from '../../../dsp/synthetic-rig.js';
import { SIMULATOR_PRESETS } from '../../../dsp/synthetic-rig.js';
import type { BroadbandLevelsSnapshot, WeightingCurve } from '../../../dsp/weighting-meters.js';
import type { StoredCalibrationFile } from '../../../persistence/session-storage.js';
import { type WsmSplCalibratorPopover } from '../../../shared-ui/wsm-spl-calibrator-popover.js';
import '../../../shared-ui/wsm-spl-calibrator-popover.js';
import { renderCalibrationSelectorSection } from './calibration-inspector-section.js';

/** Callback handlers and live telemetry state for the Live Measurement inspector. */
export interface LiveMeasurementInspectorHandlers {
  readonly slot?: LiveMeasurementSlotConfig;
  readonly delayEstimate?: DelayEstimate;
  readonly levels?: BroadbandLevelsSnapshot;
  readonly splWeighting?: WeightingCurve;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly audioInputMode?: InputSourceMode;
  readonly isHardwareDisconnected?: boolean;
  readonly availableChannels?: number;
  readonly globalReferenceChannel?: number;
  readonly showAdvanced?: boolean;
  readonly onToggleAdvanced?: () => void;
  readonly canDeleteSlot?: boolean;
  readonly onUpdateSlotMeta?: (
    partial: Partial<
      Pick<
        LiveMeasurementSlotConfig,
        'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel'
      >
    >,
  ) => void;
  readonly onDeleteSlot?: () => void;
  readonly onFindAndApplyDelay?: () => void;
  readonly onCaptureTrace?: () => void;
  readonly savedCalibrations?: readonly StoredCalibrationFile[];
  readonly activeCalibrationId?: string | null;
  readonly onSelectCalibration?: (calibrationId: string | null) => void;
  readonly onDeleteCalibration?: (calibrationId: string) => void;
  readonly onResetAveraging: () => void;
  readonly onUpdateConfig: (partial: Partial<MeasurementPipelineConfig>) => void;
  readonly onCalibrationUpload: (e: Event) => void;
  readonly mixerWatchEnabled?: boolean;
  readonly mixerWatchChannelCount?: number;
  readonly onOpenMixerWatch?: () => void;
}

function renderDbfsMeterRow(
  label: string,
  rmsDbFs: number | undefined,
  peakDbFs: number | undefined,
  testIdPrefix: string,
  isDisconnected = false,
): TemplateResult {
  const rms = !isDisconnected && rmsDbFs !== undefined && Number.isFinite(rmsDbFs) ? rmsDbFs : -140;
  const peak =
    !isDisconnected && peakDbFs !== undefined && Number.isFinite(peakDbFs) ? peakDbFs : -140;
  const toPct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
  const rmsPct = isDisconnected ? 0 : toPct(rms);
  const peakPct = isDisconnected ? 0 : toPct(peak);
  const isClip = !isDisconnected && peak >= -0.5;
  const isLow = !isDisconnected && !isClip && rms < -48;
  const fillColor = isClip
    ? '#ef4444'
    : rms >= -3
      ? '#ef4444'
      : rms >= -12
        ? '#f59e0b'
        : isLow
          ? '#64748b'
          : '#10b981';
  const displayVal = !isDisconnected && rms > -99 ? `${rms.toFixed(1)} dB` : '— dB';
  const badgeText = isDisconnected ? 'OFF' : isClip ? 'CLIP' : isLow ? 'LOW' : 'OK';
  const badgeClass = isClip ? 'clip' : isDisconnected || isLow ? 'low' : '';

  return html`
    <div class="dbfs-meter-row" data-testid="${testIdPrefix}-row">
      <span class="dbfs-meter-label">${label}</span>
      <div class="dbfs-meter-track">
        <div
          class="dbfs-meter-fill"
          style="width:${rmsPct.toFixed(1)}%;background:${fillColor};"
        ></div>
        ${
          !isDisconnected && peak > -60
            ? html`<div
                class="dbfs-meter-peak"
                style="left:calc(${peakPct.toFixed(1)}% - 1px);"
              ></div>`
            : nothing
        }
      </div>
      <span class="dbfs-meter-val" data-testid="${testIdPrefix}-rms">${displayVal}</span>
      <span class="dbfs-clip-badge ${badgeClass}" data-testid="${testIdPrefix}-clip">
        ${badgeText}
      </span>
    </div>
  `;
}

/** Renders the property inspector for a Live Measurement slot. */
export function renderLiveMeasurementInspector(
  cfg: MeasurementPipelineConfig,
  handlers: LiveMeasurementInspectorHandlers,
): TemplateResult {
  const savedCals = handlers.savedCalibrations ?? [];
  const activeCalId = handlers.activeCalibrationId ?? '';
  const slot = handlers.slot;
  const delayEst = handlers.delayEstimate;
  const inputMode = handlers.audioInputMode ?? 'simulator';
  const availCh = Math.max(2, handlers.availableChannels ?? 2);
  const channelOptions = Array.from({ length: availCh }, (_, i) => i);
  const globalRefCh = handlers.globalReferenceChannel ?? 1;
  const globalRefLabel = globalRefCh < 0 ? 'Internal Gen' : `In Ch ${globalRefCh + 1}`;
  const showAdvanced = handlers.showAdvanced ?? false;
  const isDelaySynced = delayEst !== undefined && Math.abs(cfg.delayMs - delayEst.delayMs) <= 0.1;

  return html`
    <div
      class="sbus-form-section"
      data-testid="inspector-live-measurement"
      data-doc-region="live-inspector"
    >
      <div class="sbus-form-section-title">
        <span>${slot ? `${slot.name} Settings` : 'Live Measurement Settings'}</span>
        <div style="display:flex;gap:4px;">
          ${
            handlers.onCaptureTrace
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-capture-trace"
                    title="Capture current trace into Stored Sources (Shortcut: C)"
                    @click=${handlers.onCaptureTrace}
                  >
                    Capture
                  </button>
                `
              : nothing
          }
          <button type="button" class="sbus-btn sbus-btn-xs" @click=${handlers.onResetAveraging}>
            Reset Avg
          </button>
          ${
            handlers.canDeleteSlot
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs sbus-btn-danger"
                    style="margin-inline-start:4px;"
                    data-testid="btn-delete-live-slot"
                    title="Remove this Live Measurement source"
                    @click=${handlers.onDeleteSlot}
                  >
                    Delete
                  </button>
                `
              : nothing
          }
        </div>
      </div>

      <div class="sbus-xy-grid">
        ${
          slot
            ? html`
                <div class="sbus-mini-field full-width">
                  <label for="wsm-live-slot-name">Measurement Name</label>
                  <input
                    type="text"
                    id="wsm-live-slot-name"
                    name="live-measurement-name"
                    aria-label="Live Measurement Name"
                    data-testid="input-live-slot-name"
                    .value=${slot.name}
                    @input=${(e: Event) =>
                      handlers.onUpdateSlotMeta?.({
                        name: (e.target as HTMLInputElement).value,
                      })}
                  />
                </div>

                ${
                  inputMode === 'simulator'
                    ? html`
                        <div class="sbus-mini-field full-width">
                          <label for="wsm-live-slot-preset">Simulator Rig Preset</label>
                          <select
                            id="wsm-live-slot-preset"
                            name="slot-simulator-preset"
                            aria-label="Slot Simulator Preset"
                            data-testid="select-live-slot-preset"
                            .value=${slot.simulatorPreset}
                            @change=${(e: Event) =>
                              handlers.onUpdateSlotMeta?.({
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
                          <div class="sim-banner" data-testid="simulator-description">
                            ${SIMULATOR_PRESETS[slot.simulatorPreset].description}
                          </div>
                        </div>
                      `
                    : html`
                        <div class="sbus-mini-field full-width">
                          <label for="wsm-live-slot-meas-ch">Meas Channel (M)</label>
                          <select
                            id="wsm-live-slot-meas-ch"
                            name="slot-measurement-channel"
                            aria-label="Slot Measurement Channel"
                            data-testid="select-live-slot-meas-channel"
                            .value=${String(slot.measurementChannel)}
                            @change=${(e: Event) =>
                              handlers.onUpdateSlotMeta?.({
                                measurementChannel: Number((e.target as HTMLSelectElement).value),
                              })}
                          >
                            ${channelOptions.map(
                              (ch) =>
                                html`<option
                                  value=${String(ch)}
                                  ?selected=${ch === slot.measurementChannel}
                                >
                                  Ch ${ch + 1}
                                </option>`,
                            )}
                          </select>
                        </div>
                      `
                }
              `
            : nothing
        }

        <div class="sbus-mini-field full-width">
          <span>Preamp Headroom (dBFS)</span>
          <div
            class="dbfs-meter-strip ${handlers.isHardwareDisconnected ? 'disconnected' : ''}"
            data-testid="input-dbfs-meter-strip"
          >
            ${renderDbfsMeterRow(
              'Meas M',
              handlers.levels?.inputRmsDbFs ??
                (handlers.levels
                  ? handlers.levels.levelsDb.Z.Fast - handlers.levels.splOffsetDb - cfg.gainDb
                  : undefined),
              handlers.levels?.inputPeakDbFs ??
                (handlers.levels
                  ? handlers.levels.peaksDb.Z - handlers.levels.splOffsetDb - cfg.gainDb
                  : undefined),
              'meter-meas-in',
              Boolean(handlers.isHardwareDisconnected),
            )}
            ${renderDbfsMeterRow(
              'Ref R',
              handlers.levels?.referenceRmsDb,
              handlers.levels?.referencePeakDb,
              'meter-ref-in',
              Boolean(handlers.isHardwareDisconnected),
            )}
          </div>
        </div>

        <div class="sbus-mini-field">
          <label for="wsm-ref-delay-ms">Ref Delay (ms)</label>
          <input
            type="number"
            id="wsm-ref-delay-ms"
            name="reference-delay-ms"
            step="0.1"
            aria-label="Reference Delay (ms)"
            data-testid="input-ref-delay-ms"
            .value=${String(cfg.delayMs)}
            @change=${(e: Event) =>
              handlers.onUpdateConfig({
                delayMs: Number((e.target as HTMLInputElement).value),
              })}
          />
        </div>

        <div class="sbus-mini-field">
          <span
            data-testid="delay-estimate-readout"
            style="font-variant-numeric:tabular-nums;white-space:nowrap;"
          >
            Est Delay:
            <strong style="color:var(--_sbus-text-primary);" data-testid="estimated-delay-ms"
              >${delayEst ? `${delayEst.delayMs.toFixed(2)} ms` : '—'}</strong
            >
            ${
              delayEst && delayEst.polarity < 0
                ? html`<span style="color:#f43f5e;font-weight:700;">(−POL)</span>`
                : nothing
            }
          </span>
          <button
            type="button"
            class="sbus-btn ${isDelaySynced ? '' : 'sbus-btn-primary'}"
            data-testid="btn-apply-delay"
            title=${
              isDelaySynced
                ? 'Reference delay is synced within 0.1 ms of estimated propagation delay (Shortcut: D to re-measure)'
                : 'Find propagation delay via cross-correlation and apply to Reference channel (Shortcut: D)'
            }
            @click=${handlers.onFindAndApplyDelay}
          >
            Find & Apply Delay
          </button>
        </div>

        <div class="sbus-mini-field">
          <label for="wsm-input-gain-db">Input Gain (dB)</label>
          <input
            type="number"
            id="wsm-input-gain-db"
            name="input-gain-db"
            step="0.5"
            aria-label="Input Gain (dB)"
            .value=${String(cfg.gainDb)}
            @change=${(e: Event) =>
              handlers.onUpdateConfig({
                gainDb: Number((e.target as HTMLInputElement).value),
              })}
          />
        </div>

        <div class="sbus-mini-field">
          <span>Polarity</span>
          <button
            type="button"
            class="sbus-btn ${cfg.invertPolarity ? 'sbus-btn-active' : ''}"
            aria-pressed=${String(cfg.invertPolarity)}
            @click=${() => handlers.onUpdateConfig({ invertPolarity: !cfg.invertPolarity })}
          >
            ${cfg.invertPolarity ? 'Inverted (−180°)' : 'Normal (+)'}
          </button>
        </div>

        <div class="sbus-mini-field">
          <label
            for="wsm-spl-offset-db"
            title="Acoustic SPL corresponding to 0 dBFS — shifts SPL & Show Leq readouts without moving Transfer Function or RTA dBFS traces"
          >
            SPL Offset (0 dBFS)
          </label>
          <input
            type="number"
            id="wsm-spl-offset-db"
            name="spl-offset-db"
            step="0.5"
            aria-label="SPL Offset (dB at 0 dBFS)"
            data-testid="input-spl-offset-db"
            .value=${String(cfg.splOffsetDb)}
            @change=${(e: Event) => {
              const v = parseFloat((e.target as HTMLInputElement).value);
              if (Number.isFinite(v)) handlers.onUpdateConfig({ splOffsetDb: v });
            }}
          />
        </div>

        <div class="sbus-mini-field">
          <span>Acoustic SPL Cal</span>
          <button
            type="button"
            class="sbus-btn"
            data-testid="btn-calibrate-spl"
            aria-expanded="false"
            title="Match SPL Offset against a 94 / 114 dB pistonphone calibrator or reference SPL meter"
            @click=${(e: Event) => {
              const btn = e.currentTarget as HTMLElement;
              const pop = btn.parentElement?.querySelector(
                'wsm-spl-calibrator-popover',
              ) as WsmSplCalibratorPopover | null;
              pop?.toggle(btn);
            }}
          >
            Calibrate SPL…
          </button>
          <wsm-spl-calibrator-popover
            popover-id="wsm-inspector-cal-pop"
            slot-name=${slot?.name ?? cfg.name}
            .splOffsetDb=${cfg.splOffsetDb}
            .levels=${handlers.levels}
            spl-weighting=${handlers.splWeighting ?? 'A'}
            @update-measurement-config=${(
              e: CustomEvent<{ partial: Partial<MeasurementPipelineConfig> }>,
            ) => handlers.onUpdateConfig(e.detail.partial)}
          ></wsm-spl-calibrator-popover>
        </div>

        <div class="sbus-mini-field full-width">
          <label for="wsm-feedback-mode">Feedback Watch Mode</label>
          <select
            id="wsm-feedback-mode"
            name="feedback-watch-mode"
            aria-label="Feedback Watch Mode"
            data-testid="select-feedback-mode"
            .value=${cfg.feedbackMode ?? 'foh-normal'}
            @change=${(e: Event) =>
              handlers.onUpdateConfig({
                feedbackMode: (e.target as HTMLSelectElement).value as FeedbackSensitivityMode,
              })}
          >
            <option value="foh-normal">FOH Concert Strict</option>
            <option value="monitor-sensitive">Soundcheck / Wedge Ring-Out</option>
            <option value="custom">Custom Thresholds</option>
            <option value="off">Off</option>
          </select>
        </div>

        <div class="sbus-mini-field full-width">
          <label
            for="wsm-feedback-ref-mode"
            title="How Reference (R) relates to single-mic Feedback Watch"
          >
            Feedback Ref (R) Role
          </label>
          <select
            id="wsm-feedback-ref-mode"
            name="feedback-ref-mode"
            aria-label="Feedback Reference Role"
            data-testid="select-feedback-ref-mode"
            .value=${cfg.feedbackRefMode ?? 'closed-loop-mix'}
            @change=${(e: Event) =>
              handlers.onUpdateConfig({
                feedbackRefMode: (e.target as HTMLSelectElement).value as FeedbackReferenceMode,
              })}
          >
            <option value="closed-loop-mix">Console Mix (Tag In-Mix vs Stage)</option>
            <option value="playback-veto">Playback / Stem Veto (Suppress R)</option>
            <option value="ignore">Ignore Reference</option>
          </select>
        </div>

        ${
          handlers.onOpenMixerWatch
            ? html`
                <div class="sbus-mini-field full-width">
                  <button
                    type="button"
                    class="sbus-btn ${handlers.mixerWatchEnabled ? 'sbus-btn-accent' : ''}"
                    data-testid="btn-tuning-mixer-watch"
                    style="width:100%;justify-content:space-between;overflow:hidden;gap:6px;"
                    title="Watch up to 32 mixer USB inputs to pinpoint which channel is feeding back"
                    @click=${handlers.onOpenMixerWatch}
                  >
                    <span
                      style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
                      >Mixer Input Watch</span
                    >
                    <span style="flex-shrink:0;white-space:nowrap;">
                      ${
                        handlers.mixerWatchEnabled
                          ? `ON · ${handlers.mixerWatchChannelCount ?? 0} ch`
                          : 'Configure…'
                      }
                    </span>
                  </button>
                </div>
              `
            : nothing
        }
        ${renderCalibrationSelectorSection({
          savedCalibrations: savedCals,
          activeCalibrationId: activeCalId,
          onSelectCalibration: handlers.onSelectCalibration,
          onDeleteCalibration: handlers.onDeleteCalibration,
          onCalibrationUpload: handlers.onCalibrationUpload,
        })}

        <div class="sbus-mini-field full-width" style="margin-top:4px;">
          <button
            type="button"
            class="sbus-btn"
            data-testid="btn-toggle-advanced-meas"
            aria-expanded=${String(showAdvanced)}
            style="width:100%;justify-content:space-between;"
            @click=${handlers.onToggleAdvanced}
          >
            <span>Advanced Settings</span>
            <span
              style="display:inline-flex;align-items:center;transition:transform 0.15s ease;transform:${
                showAdvanced ? 'rotate(180deg)' : 'none'
              };"
              aria-hidden="true"
              >${renderChevronDownSvg()}</span
            >
          </button>
        </div>

        ${
          showAdvanced
            ? html`
                <wsm-advanced-settings
                  .cfg=${cfg}
                  .liveSlot=${slot}
                  input-mode=${inputMode}
                  .channelOptions=${channelOptions}
                  global-ref-label=${globalRefLabel}
                  @update-slot-meta=${(
                    e: CustomEvent<{
                      partial: Partial<Pick<LiveMeasurementSlotConfig, 'referenceChannel'>>;
                    }>,
                  ) => handlers.onUpdateSlotMeta?.(e.detail.partial)}
                  @update-measurement-config=${(
                    e: CustomEvent<{ partial: Partial<MeasurementPipelineConfig> }>,
                  ) => handlers.onUpdateConfig(e.detail.partial)}
                ></wsm-advanced-settings>
              `
            : nothing
        }
      </div>
    </div>
  `;
}
