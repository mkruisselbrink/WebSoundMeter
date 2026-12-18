// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded `<wsm-advanced-settings>` Lit custom element rendering collapsible FFT,
 * windowing, averaging, and input pre-filter settings for Live Measurement slots.
 */

import type { OctaveSmoothingType, WindowFunctionType } from 'stagebus/dsp';
import { WINDOW_FUNCTION_LABELS } from 'stagebus/dsp';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type {
  InputPreFilterType,
  MeasurementPipelineConfig,
} from '../../../../dsp/analyzer-pipeline.js';
import { REFERENCE_CHANNEL_GLOBAL } from '../../../../dsp/analyzer-pipeline.js';
import type {
  InputSourceMode,
  LiveMeasurementSlotConfig,
} from '../../../../dsp/dsp-worker-protocol.js';
import type { AveragingType, TransferEstimatorType } from '../../../../dsp/transfer-function.js';

@customElement('wsm-advanced-settings')
/**
 * Collapsible advanced transform, averaging, and channel pre-filter settings component.
 *
 * @fires update-slot-meta - Dispatched when slot reference channel override changes.
 * @fires update-measurement-config - Dispatched when shared measurement pipeline config changes.
 */
export class WsmAdvancedSettings extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    css`
      :host {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 5px 6px;
        box-sizing: border-box;
      }

      * {
        box-sizing: border-box;
      }

      .adv-section-divider {
        margin-top: 4px;
        padding-top: 6px;
        border-top: 1px solid var(--_sbus-border-subtle);
      }

      .adv-section-heading-accent {
        color: var(--_sbus-accent-bright);
        font-weight: 600;
        text-transform: uppercase;
      }

      .adv-section-heading-muted {
        color: var(--_sbus-text-muted);
        font-weight: 600;
        text-transform: uppercase;
      }
    `,
  ];

  @property({ attribute: false })
  public cfg: MeasurementPipelineConfig | null = null;

  @property({ attribute: false })
  public liveSlot?: LiveMeasurementSlotConfig;

  @property({ type: String, attribute: 'input-mode' })
  public inputMode: InputSourceMode = 'simulator';

  @property({ attribute: false })
  public channelOptions: readonly number[] = [0, 1];

  @property({ type: String, attribute: 'global-ref-label' })
  public globalRefLabel = 'In Ch 2';

  private emitSlotMeta(
    partial: Partial<Pick<LiveMeasurementSlotConfig, 'referenceChannel'>>,
  ): void {
    this.dispatchEvent(
      new CustomEvent('update-slot-meta', {
        detail: { partial },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitConfig(partial: Partial<MeasurementPipelineConfig>): void {
    this.dispatchEvent(
      new CustomEvent('update-measurement-config', {
        detail: { partial },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected render() {
    const cfg = this.cfg;
    if (!cfg) return nothing;
    const slot = this.liveSlot;

    return html`
      ${
        slot && this.inputMode === 'hardware'
          ? html`
              <div class="sbus-mini-field full-width">
                <label for="wsm-live-slot-ref-ch">Ref Channel (R) Override</label>
                <select
                  id="wsm-live-slot-ref-ch"
                  name="slot-reference-channel"
                  aria-label="Slot Reference Channel"
                  data-testid="select-live-slot-ref-channel"
                  .value=${String(slot.referenceChannel)}
                  @change=${(e: Event) =>
                    this.emitSlotMeta({
                      referenceChannel: Number((e.target as HTMLSelectElement).value),
                    })}
                >
                  <option
                    value=${String(REFERENCE_CHANNEL_GLOBAL)}
                    ?selected=${slot.referenceChannel === REFERENCE_CHANNEL_GLOBAL}
                  >
                    Follow Global Ref (${this.globalRefLabel})
                  </option>
                  <option value="-1" ?selected=${slot.referenceChannel === -1}>
                    Internal Gen Loopback
                  </option>
                  ${this.channelOptions.map(
                    (ch) =>
                      html`<option value=${String(ch)} ?selected=${ch === slot.referenceChannel}>
                        Ch ${ch + 1}
                      </option>`,
                  )}
                </select>
              </div>
            `
          : nothing
      }

      <div class="sbus-mini-field full-width adv-section-divider">
        <span class="adv-section-heading-accent">
          Shared Transform &amp; Averaging (All Live Measurements)
        </span>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-fft-size">FFT Size</label>
        <select
          id="wsm-fft-size"
          name="fft-size"
          aria-label="FFT Size"
          data-testid="select-fft-size"
          .value=${String(cfg.fftSize)}
          @change=${(e: Event) =>
            this.emitConfig({
              fftSize: Number((e.target as HTMLSelectElement).value),
            })}
        >
          <option value="1024">1024 (21 ms)</option>
          <option value="2048">2048 (43 ms)</option>
          <option value="4096">4096 (85 ms)</option>
          <option value="8192">8192 (171 ms)</option>
          <option value="16384">16384 (341 ms)</option>
          <option value="32768">32768 (683 ms)</option>
        </select>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-window-type">Window Function</label>
        <select
          id="wsm-window-type"
          name="window-function"
          aria-label="Window Function"
          .value=${cfg.windowType}
          @change=${(e: Event) =>
            this.emitConfig({
              windowType: (e.target as HTMLSelectElement).value as WindowFunctionType,
            })}
        >
          ${Object.entries(WINDOW_FUNCTION_LABELS).map(
            ([k, label]) => html`<option value=${k}>${label}</option>`,
          )}
        </select>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-averaging-mode">Averaging Mode</label>
        <select
          id="wsm-averaging-mode"
          name="averaging-mode"
          aria-label="Averaging Mode"
          .value=${cfg.averagingType}
          @change=${(e: Event) =>
            this.emitConfig({
              averagingType: (e.target as HTMLSelectElement).value as AveragingType,
            })}
        >
          <option value="fifo">FIFO Window</option>
          <option value="lpf">LPF / Exponential</option>
          <option value="off">Off (Instant)</option>
        </select>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-fifo-depth">FIFO Averages</label>
        <select
          id="wsm-fifo-depth"
          name="fifo-averages"
          aria-label="FIFO Averages"
          .value=${String(cfg.fifoDepth)}
          @change=${(e: Event) =>
            this.emitConfig({
              fifoDepth: Number((e.target as HTMLSelectElement).value),
            })}
        >
          <option value="4">4 Frames</option>
          <option value="8">8 Frames</option>
          <option value="16">16 Frames</option>
          <option value="32">32 Frames</option>
          <option value="64">64 Frames</option>
        </select>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-octave-smoothing">Octave Smoothing</label>
        <select
          id="wsm-octave-smoothing"
          name="octave-smoothing"
          aria-label="Octave Smoothing"
          data-testid="select-smoothing"
          .value=${cfg.octaveSmoothing}
          @change=${(e: Event) =>
            this.emitConfig({
              octaveSmoothing: (e.target as HTMLSelectElement).value as OctaveSmoothingType,
            })}
        >
          <option value="off">None (Narrowband)</option>
          <option value="1/48">1/48 Octave</option>
          <option value="1/24">1/24 Octave</option>
          <option value="1/12">1/12 Octave</option>
          <option value="1/6">1/6 Octave</option>
          <option value="1/3">1/3 Octave</option>
          <option value="1/1">1 Octave</option>
        </select>
      </div>

      <div class="sbus-mini-field">
        <label for="wsm-tf-estimator">TF Estimator</label>
        <select
          id="wsm-tf-estimator"
          name="tf-estimator"
          aria-label="TF Estimator"
          .value=${cfg.estimator}
          @change=${(e: Event) =>
            this.emitConfig({
              estimator: (e.target as HTMLSelectElement).value as TransferEstimatorType,
            })}
        >
          <option value="h1">H1 Cross-Spectrum</option>
          <option value="ratio">|M| / |R| Ratio</option>
        </select>
      </div>

      <div class="sbus-mini-field full-width adv-section-divider">
        <span class="adv-section-heading-muted">Channel Pre-Filter</span>
      </div>

      <div class="sbus-mini-field full-width">
        <label for="wsm-input-filter">Input Filter</label>
        <select
          id="wsm-input-filter"
          name="input-filter"
          aria-label="Input Filter"
          .value=${cfg.inputFilter}
          @change=${(e: Event) =>
            this.emitConfig({
              inputFilter: (e.target as HTMLSelectElement).value as InputPreFilterType,
            })}
        >
          <option value="Z">Z (Flat / None)</option>
          <option value="A">A-Weighting</option>
          <option value="C">C-Weighting</option>
        </select>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-advanced-settings': WsmAdvancedSettings;
  }
}
