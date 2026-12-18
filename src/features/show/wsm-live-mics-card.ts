// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-live-mics-card>` rendering Live Mics & SPL Watch slot rows,
 * simulator/hardware channel selectors, gain/offset calibration controls, and feedback sensitivity.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { evaluateMonitoredMetricDb, isSilenceFloorDb } from '../../domain/spl/spl-compliance.js';
import type { SourceData } from '../../domain/sources/source-data.js';
import {
  type MeasurementPipelineConfig,
  REFERENCE_CHANNEL_GLOBAL,
} from '../../dsp/analyzer-pipeline.js';
import type { InputSourceMode, LiveMeasurementSlotConfig } from '../../dsp/dsp-worker-protocol.js';
import type { FeedbackSensitivityMode } from '../../dsp/feedback-detector.js';
import {
  DEFAULT_SPL_ALERT_THRESHOLDS,
  type SplAlertThresholds,
} from '../../dsp/spl-history-types.js';
import { SIMULATOR_PRESETS, type SimulatorPresetId } from '../../dsp/synthetic-rig.js';
import type { WeightingCurve } from '../../dsp/weighting-meters.js';
import type { WsmSplCalibratorPopover } from '../../shared-ui/wsm-spl-calibrator-popover.js';
import '../../shared-ui/wsm-spl-calibrator-popover.js';
import { wsmShowCardHostCss } from './wsm-show-sidebar.css.js';

@customElement('wsm-live-mics-card')
/**
 * Live Mics & SPL Watch card shared by `<wsm-show-sidebar>` and `<wsm-mobile-show-deck>`.
 *
 * @fires open-mixer-watch - Emitted when Mixer Watch button is clicked.
 * @fires add-live-slot - Emitted when + Mic button is clicked.
 * @fires select-slot - Emitted when a mic row is selected (`detail: { slotId }`).
 * @fires delete-slot - Emitted when a mic row's delete button is clicked (`detail: { slotId }`).
 * @fires toggle-slot-visibility - Emitted when a mic visibility checkbox toggles (`detail: { slotId, visible }`).
 * @fires update-slot-meta - Emitted when slot metadata changes (`detail: { slotId, partial }`).
 * @fires update-slot-config - Emitted when gain, offset, or feedback mode changes (`detail: { slotId, partial }`).
 */
export class WsmLiveMicsCard extends LitElement {
  static styles = wsmShowCardHostCss;

  @property({ type: String })
  public audioInputMode: InputSourceMode = 'simulator';

  @property({ type: Number })
  public availableChannels = 2;

  @property({ type: Number })
  public globalReferenceChannel = 1;

  @property({ type: String })
  public splWeighting: WeightingCurve = 'A';

  @property({ type: String })
  public selectedSourceId = 'live-measurement';

  @property({ attribute: false })
  public liveSlots: readonly LiveMeasurementSlotConfig[] = [];

  @property({ attribute: false })
  public liveSources: readonly SourceData[] = [];

  @property({ attribute: false })
  public splAlertThresholds: SplAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;

  @property({ type: Boolean })
  public mixerWatchEnabled = false;

  @property({ type: Number })
  public mixerWatchChannelCount = 0;

  @property({ type: Boolean })
  public showMixerWatchButton = true;

  @property({ type: Boolean })
  public showAddMicButton = true;

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    const sourceById = new Map<string, SourceData>();
    for (const src of this.liveSources) {
      sourceById.set(src.id, src);
    }
    const availCh = Math.max(2, this.availableChannels);
    const channelOptions = Array.from({ length: availCh }, (_, i) => i);
    const globalRefLabel =
      this.globalReferenceChannel < 0 ? 'Internal Gen' : `In Ch ${this.globalReferenceChannel + 1}`;
    const canDeleteSlot = this.liveSlots.length > 1;

    return html`
      <div
        class="sbus-form-section card-live-mics"
        data-testid="card-live-mics-watch"
        data-doc-region="show-live-mics"
      >
        <div class="sbus-form-section-title">
          <span>Live Mics & SPL Watch (${this.liveSlots.length})</span>
          <div class="show-card-actions">
            ${
              this.showMixerWatchButton
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs ${this.mixerWatchEnabled ? 'sbus-btn-accent' : ''}"
                      data-testid="btn-open-mixer-watch"
                      title="Configure up to 32 watched mixer USB inputs & patch presets for culprit attribution"
                      @click=${() => this.emit('open-mixer-watch')}
                      @pointerenter=${() => this.emit('prefetch-mixer-watch')}
                    >
                      ${
                        this.mixerWatchEnabled
                          ? `Mixer (${this.mixerWatchChannelCount})`
                          : 'Mixer Watch'
                      }
                    </button>
                  `
                : nothing
            }
            ${
              this.showAddMicButton
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      data-testid="btn-show-add-meas"
                      title="Add Live Measurement Microphone"
                      @click=${() => this.emit('add-live-slot')}
                    >
                      + Mic
                    </button>
                  `
                : nothing
            }
          </div>
        </div>

        <div class="show-mic-list">
          ${this.liveSlots.map((slot) => {
            const src = sourceById.get(slot.id);
            const levels = src?.levels;
            const laeq15 = levels?.rollingLeq?.leq15m.A ?? levels?.levelsDb.A.Leq ?? -40.0;
            const laf = levels?.levelsDb.A.Fast ?? -40.0;
            const monitoredSlotDb = evaluateMonitoredMetricDb(
              levels,
              this.splAlertThresholds,
              'show',
              this.splWeighting,
              'Fast',
            );
            const slotIsLimit =
              this.splAlertThresholds.enabled && monitoredSlotDb >= this.splAlertThresholds.limitDb;
            const slotIsWarn =
              this.splAlertThresholds.enabled &&
              !slotIsLimit &&
              monitoredSlotDb >= this.splAlertThresholds.warningDb;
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
            const isSelected = this.selectedSourceId === slot.id;

            return html`
              <div
                class="show-mic-row ${isSelected ? 'selected' : ''}"
                data-testid="show-mic-${slot.id}"
                @click=${() => this.emit('select-slot', { slotId: slot.id })}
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
                        this.emit('toggle-slot-visibility', {
                          slotId: slot.id,
                          visible: (e.target as HTMLInputElement).checked,
                        })}
                    />
                    <span
                      class="source-color-dot"
                      style=${styleMap({ backgroundColor: slot.color })}
                    ></span>
                    <strong class="source-name" title=${slot.name}>${slot.name}</strong>
                  </div>
                  <div class="show-mic-right">
                    <span
                      class="show-mic-spl-badge ${slotBadgeClass}"
                      title="LAeq,15m: ${laeq15Title} · Fast: ${lafTitle}"
                    >
                      ${slotBadgePrefix}${laeq15Display} <small>Aeq15</small>
                    </span>
                    ${
                      canDeleteSlot
                        ? html`
                            <button
                              type="button"
                              class="sbus-btn sbus-btn-xs sbus-btn-danger"
                              title="Remove ${slot.name}"
                              @click=${(e: Event) => {
                                e.stopPropagation();
                                this.emit('delete-slot', { slotId: slot.id });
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
                  this.audioInputMode === 'simulator'
                    ? html`
                        <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                          <span class="label-muted">Sim Rig:</span>
                          <select
                            name="show-sim-preset-${slot.id}"
                            aria-label="Simulator Rig Preset for ${slot.name}"
                            data-testid="select-show-sim-preset-${slot.id}"
                            class="show-sim-preset-select"
                            .value=${slot.simulatorPreset}
                            @change=${(e: Event) =>
                              this.emit('update-slot-meta', {
                                slotId: slot.id,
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
                                this.emit('update-slot-meta', {
                                  slotId: slot.id,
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
                                this.emit('update-slot-meta', {
                                  slotId: slot.id,
                                  partial: {
                                    referenceChannel: Number((e.target as HTMLSelectElement).value),
                                  },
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
                            this.emit('update-slot-config', {
                              slotId: slot.id,
                              partial: { gainDb: v },
                            });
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
                            this.emit('update-slot-config', {
                              slotId: slot.id,
                              partial: { splOffsetDb: v },
                            });
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs show-cal-btn"
                      data-testid="btn-show-cal-${slot.id}"
                      aria-expanded="false"
                      title="Calibrate ${slot.name} to 94 / 114 dB pistonphone or reference SPL meter"
                      @click=${(e: Event) => {
                        e.stopPropagation();
                        const btn = e.currentTarget as HTMLElement;
                        const pop = btn
                          .closest('.show-mic-bottom')
                          ?.querySelector(
                            'wsm-spl-calibrator-popover',
                          ) as WsmSplCalibratorPopover | null;
                        pop?.toggle(btn);
                      }}
                    >
                      Cal…
                    </button>
                  </div>
                  <wsm-spl-calibrator-popover
                    popover-id="show-cal-pop-${slot.id}"
                    slot-name=${slot.name}
                    .splOffsetDb=${slot.config.splOffsetDb}
                    .levels=${levels}
                    spl-weighting=${this.splWeighting}
                    @update-measurement-config=${(
                      e: CustomEvent<{ partial: Partial<MeasurementPipelineConfig> }>,
                    ) => {
                      e.stopPropagation();
                      this.emit('update-slot-config', {
                        slotId: slot.id,
                        partial: e.detail.partial,
                      });
                    }}
                  ></wsm-spl-calibrator-popover>
                </div>

                <div class="show-mic-bottom" @click=${(e: Event) => e.stopPropagation()}>
                  <span class="label-muted">FB Watch:</span>
                  <select
                    name="show-fb-mode-${slot.id}"
                    aria-label="Feedback Watch Sensitivity for ${slot.name}"
                    data-testid="select-fb-mode-${slot.id}"
                    .value=${fbMode}
                    @change=${(e: Event) =>
                      this.emit('update-slot-config', {
                        slotId: slot.id,
                        partial: {
                          feedbackMode: (e.target as HTMLSelectElement)
                            .value as FeedbackSensitivityMode,
                        },
                      })}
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
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-live-mics-card': WsmLiveMicsCard;
  }
}
