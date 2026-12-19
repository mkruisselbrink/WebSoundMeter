// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-live-inspector>` rendering Live Measurement slot controls:
 * slot metadata, simulator/channel routing, headroom meters, delay finder, gain/SPL
 * calibration, feedback mode, Mixer Watch trigger, and collapsible advanced settings.
 */

import { renderChevronDownSvg } from 'stagebus/ui/icons';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type {
  FeedbackReferenceMode,
  FeedbackSensitivityMode,
} from '../../../../domain/feedback/types.js';
import {
  DEFAULT_MEASUREMENT_CONFIG,
  type MeasurementPipelineConfig,
} from '../../../../domain/measurement/measurement-config.js';
import type {
  LiveMeasurementSlotConfig,
  StoredCalibrationFile,
} from '../../../../domain/sources/live-slot.js';
import type { DelayEstimate } from '../../../../domain/sources/source-data.js';
import type {
  BroadbandLevelsSnapshot,
  WeightingCurve,
} from '../../../../domain/spl/metering-types.js';
import type { InputSourceMode, SimulatorPresetId } from '../../../../domain/workspace/types.js';
import { SIMULATOR_PRESETS } from '../../../../dsp/synthetic-rig.js';
import type { WsmSplCalibratorPopover } from '../../../../shared-ui/wsm-spl-calibrator-popover.js';
import '../../../../shared-ui/wsm-spl-calibrator-popover.js';
import '../calibration/wsm-calibration-selector.js';
import { wsmInspectorCss } from '../wsm-inspector.css.js';
import './wsm-dbfs-meter-strip.js';

@customElement('wsm-live-inspector')
/**
 * Property inspector for a Live Measurement source in `<wsm-tuning-sidebar>`.
 *
 * @fires capture-trace - Emitted when Capture is clicked.
 * @fires reset-averaging - Emitted when Reset Avg is clicked.
 * @fires delete-live-slot - Emitted when Delete is clicked.
 * @fires update-slot-meta - Emitted when slot name, simulator preset, or routing changes (`detail: { partial }`).
 * @fires find-and-apply-delay - Emitted when Find & Apply Delay is clicked.
 * @fires update-measurement-config - Emitted when measurement config fields change (`detail: { partial }`).
 * @fires open-mixer-watch - Emitted when Mixer Input Watch button is clicked.
 * @fires select-calibration - Emitted/bubbled from `<wsm-calibration-selector>`.
 * @fires delete-calibration - Emitted/bubbled from `<wsm-calibration-selector>`.
 * @fires upload-calibration - Emitted/bubbled from `<wsm-calibration-selector>`.
 * @fires toggle-advanced - Emitted when Advanced Settings accordion button is clicked.
 */
export class WsmLiveInspector extends LitElement {
  static styles = wsmInspectorCss;

  @property({ attribute: false })
  public cfg: MeasurementPipelineConfig = { ...DEFAULT_MEASUREMENT_CONFIG };

  @property({ attribute: false })
  public liveSlot?: LiveMeasurementSlotConfig;

  @property({ attribute: false })
  public delayEstimate?: DelayEstimate;

  @property({ attribute: false })
  public levels?: BroadbandLevelsSnapshot;

  @property({ type: String })
  public splWeighting: WeightingCurve = 'A';

  @property({ type: String })
  public audioInputMode: InputSourceMode = 'simulator';

  @property({ type: Boolean })
  public isHardwareDisconnected = false;

  @property({ type: Number })
  public availableChannels = 2;

  @property({ type: Number })
  public globalReferenceChannel = 1;

  @property({ type: Boolean })
  public showAdvanced = false;

  @property({ type: Boolean })
  public canDeleteSlot = false;

  @property({ attribute: false })
  public savedCalibrations: readonly StoredCalibrationFile[] = [];

  @property({ type: String })
  public activeCalibrationId = '';

  @property({ type: Boolean })
  public mixerWatchEnabled = false;

  @property({ type: Number })
  public mixerWatchChannelCount = 0;

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    const slot = this.liveSlot;
    const cfg = this.cfg;
    const delayEst = this.delayEstimate;
    const availCh = Math.max(2, this.availableChannels);
    const channelOptions = Array.from({ length: availCh }, (_, i) => i);
    const globalRefLabel =
      this.globalReferenceChannel < 0 ? 'Internal Gen' : `In Ch ${this.globalReferenceChannel + 1}`;
    const isDelaySynced = delayEst !== undefined && Math.abs(cfg.delayMs - delayEst.delayMs) <= 0.1;

    return html`
      <div
        class="sbus-form-section"
        data-testid="inspector-live-measurement"
        data-doc-region="live-inspector"
      >
        <div class="sbus-form-section-title">
          <span>${slot ? `${slot.name} Settings` : 'Live Measurement Settings'}</span>
          <div class="wsm-insp-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              data-testid="btn-capture-trace"
              title="Capture current trace into Stored Sources (Shortcut: C)"
              @click=${() => this.emit('capture-trace')}
            >
              Capture
            </button>
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              @click=${() => this.emit('reset-averaging')}
            >
              Reset Avg
            </button>
            ${
              this.canDeleteSlot
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs sbus-btn-danger wsm-btn-delete-gap"
                      data-testid="btn-delete-live-slot"
                      title="Remove this Live Measurement source"
                      @click=${() => this.emit('delete-live-slot')}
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
                        this.emit('update-slot-meta', {
                          partial: { name: (e.target as HTMLInputElement).value },
                        })}
                    />
                  </div>

                  ${
                    this.audioInputMode === 'simulator'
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
                                this.emit('update-slot-meta', {
                                  partial: {
                                    simulatorPreset: (e.target as HTMLSelectElement)
                                      .value as SimulatorPresetId,
                                  },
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
                                this.emit('update-slot-meta', {
                                  partial: {
                                    measurementChannel: Number(
                                      (e.target as HTMLSelectElement).value,
                                    ),
                                  },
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
            <wsm-dbfs-meter-strip
              .levels=${this.levels}
              .gainDb=${cfg.gainDb}
              .isHardwareDisconnected=${this.isHardwareDisconnected}
            ></wsm-dbfs-meter-strip>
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
                this.emit('update-measurement-config', {
                  partial: { delayMs: Number((e.target as HTMLInputElement).value) },
                })}
            />
          </div>

          <div class="sbus-mini-field">
            <span data-testid="delay-estimate-readout" class="wsm-delay-est-readout">
              Est Delay:
              <strong class="wsm-delay-est-val" data-testid="estimated-delay-ms"
                >${delayEst ? `${delayEst.delayMs.toFixed(2)} ms` : '—'}</strong
              >
              ${
                delayEst && delayEst.polarity < 0
                  ? html`<span class="wsm-pol-inv">(−POL)</span>`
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
              @click=${() => this.emit('find-and-apply-delay')}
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
                this.emit('update-measurement-config', {
                  partial: { gainDb: Number((e.target as HTMLInputElement).value) },
                })}
            />
          </div>

          <div class="sbus-mini-field">
            <span>Polarity</span>
            <button
              type="button"
              class="sbus-btn ${cfg.invertPolarity ? 'sbus-btn-active' : ''}"
              aria-pressed=${String(cfg.invertPolarity)}
              @click=${() =>
                this.emit('update-measurement-config', {
                  partial: { invertPolarity: !cfg.invertPolarity },
                })}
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
                if (Number.isFinite(v)) {
                  this.emit('update-measurement-config', { partial: { splOffsetDb: v } });
                }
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
                const pop = this.renderRoot.querySelector(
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
              .levels=${this.levels}
              spl-weighting=${this.splWeighting}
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
                this.emit('update-measurement-config', {
                  partial: {
                    feedbackMode: (e.target as HTMLSelectElement).value as FeedbackSensitivityMode,
                  },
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
                this.emit('update-measurement-config', {
                  partial: {
                    feedbackRefMode: (e.target as HTMLSelectElement).value as FeedbackReferenceMode,
                  },
                })}
            >
              <option value="closed-loop-mix">Console Mix (Tag In-Mix vs Stage)</option>
              <option value="playback-veto">Playback / Stem Veto (Suppress R)</option>
              <option value="ignore">Ignore Reference</option>
            </select>
          </div>

          <div class="sbus-mini-field full-width">
            <button
              type="button"
              class="sbus-btn wsm-btn-full-split ${this.mixerWatchEnabled ? 'sbus-btn-accent' : ''}"
              data-testid="btn-tuning-mixer-watch"
              title="Watch up to 32 mixer USB inputs to pinpoint which channel is feeding back"
              @click=${() => this.emit('open-mixer-watch')}
              @pointerenter=${() => this.emit('prefetch-mixer-watch')}
            >
              <span class="wsm-btn-label-ellipsis">Mixer Input Watch</span>
              <span class="wsm-btn-badge-nowrap">
                ${this.mixerWatchEnabled ? `ON · ${this.mixerWatchChannelCount} ch` : 'Configure…'}
              </span>
            </button>
          </div>

          <wsm-calibration-selector
            .savedCalibrations=${this.savedCalibrations}
            .activeCalibrationId=${this.activeCalibrationId}
          ></wsm-calibration-selector>

          <div class="sbus-mini-field full-width wsm-adv-toggle-field">
            <button
              type="button"
              class="sbus-btn wsm-btn-full-split"
              data-testid="btn-toggle-advanced-meas"
              aria-expanded=${String(this.showAdvanced)}
              @click=${() => this.emit('toggle-advanced')}
            >
              <span>Advanced Settings</span>
              <span class="wsm-adv-chevron ${this.showAdvanced ? 'open' : ''}" aria-hidden="true"
                >${renderChevronDownSvg()}</span
              >
            </button>
          </div>

          ${
            this.showAdvanced
              ? html`
                  <wsm-advanced-settings
                    .cfg=${cfg}
                    .liveSlot=${slot}
                    input-mode=${this.audioInputMode}
                    .channelOptions=${channelOptions}
                    global-ref-label=${globalRefLabel}
                  ></wsm-advanced-settings>
                `
              : nothing
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-live-inspector': WsmLiveInspector;
  }
}
