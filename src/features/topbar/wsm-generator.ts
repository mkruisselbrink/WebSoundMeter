// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar signal generator toggle and configuration popover custom element (`<wsm-generator>`).
 */

import { renderChevronDownSvg, renderSineWaveIconSvg } from 'stagebus/ui/icons';
import { syncAnchoredPopoverToggle } from 'stagebus/ui/popover';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { InputSourceMode } from '../../dsp/dsp-worker-protocol.js';
import {
  DEFAULT_GENERATOR_CONFIG,
  GENERATOR_SIGNAL_LABELS,
  type GeneratorSignalType,
  type SignalGeneratorConfig,
} from '../../dsp/signal-generator.js';
import { wsmTopbarGroupCss } from './wsm-topbar.css.js';

const SHORT_SIGNAL_NAMES: Record<GeneratorSignalType, string> = {
  pink: 'Pink',
  white: 'White',
  brown: 'Brown',
  burst: 'Burst',
  sine: 'Sine',
  sweep: 'Sweep',
};

@customElement('wsm-generator')
/**
 * Topbar signal generator split pill and configuration popover (`<wsm-generator>`).
 *
 * @fires toggle-generator - Emitted when the generator toggle button is clicked.
 * @fires generator-type-change - Emitted when waveform changes (`detail: { type }`).
 * @fires generator-level-change - Emitted when output level changes (`detail: { levelDbFs }`).
 * @fires generator-output-change - Emitted when hardware output channel changes (`detail: { outCh }`).
 */
export class WsmGenerator extends LitElement {
  static styles = wsmTopbarGroupCss;

  @property({ type: String })
  public audioInputMode: InputSourceMode = 'simulator';

  @property({ type: Number })
  public availableOutputChannels = 2;

  @property({ type: Number })
  public generatorOutputChannel = -1;

  @property({ attribute: false })
  public genConfig: SignalGeneratorConfig = { ...DEFAULT_GENERATOR_CONFIG };

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    const outputChannelIndices = Array.from({ length: this.availableOutputChannels }, (_, i) => i);
    const shortSig = SHORT_SIGNAL_NAMES[this.genConfig.type] ?? 'Pink';
    const outSummary =
      this.audioInputMode === 'hardware'
        ? this.generatorOutputChannel === -1
          ? ' · Out 1+2'
          : this.generatorOutputChannel === -2
            ? ' · Muted'
            : ` · Out ${this.generatorOutputChannel + 1}`
        : '';

    return html`
      <div class="sbus-topbar-zone" role="group" aria-label="Signal Generator">
        <div class="sbus-split-pill">
          <button
            type="button"
            class="wsm-gen-toggle-btn"
            data-testid="btn-generator-toggle"
            data-variant="gen"
            aria-label="Signal Generator"
            aria-pressed=${String(this.genConfig.enabled)}
            title="Toggle Signal Generator On / Off"
            @click=${() => this.emit('toggle-generator')}
          >
            ${renderSineWaveIconSvg()}
            <span class="sbus-hide-below-narrow"
              >Gen<span class="sbus-hide-below-medium"
                >${this.genConfig.enabled ? ' ON' : ''}</span
              ></span
            >
          </button>
          <button
            type="button"
            class="wsm-gen-summary-btn"
            data-testid="btn-gen-popover"
            data-popover-trigger="wsm-gen-popover"
            popovertarget="wsm-gen-popover"
            aria-label="Signal Generator Settings"
            aria-expanded="false"
            title="Signal Generator Waveform, Level & Output Routing"
          >
            <span class="sbus-hide-below-xlarge"
              >${shortSig} ${this.genConfig.levelDbFs}dB${outSummary}</span
            >
            ${renderChevronDownSvg()}
          </button>
        </div>

        <div
          id="wsm-gen-popover"
          popover="auto"
          class="sbus-popover"
          data-doc-region="gen-popover"
          @toggle=${(ev: Event) => {
            syncAnchoredPopoverToggle(ev, this.renderRoot);
          }}
        >
          <div class="sbus-popover-title">Signal Generator</div>
          <div class="sbus-popover-grid">
            <div class="sbus-popover-row">
              <label for="wsm-select-generator-type">Signal Waveform</label>
              <select
                id="wsm-select-generator-type"
                name="generator-signal-type"
                aria-label="Generator Signal Type"
                data-testid="select-generator-type"
                .value=${this.genConfig.type}
                @change=${(e: Event) =>
                  this.emit('generator-type-change', {
                    type: (e.target as HTMLSelectElement).value as GeneratorSignalType,
                  })}
              >
                ${Object.entries(GENERATOR_SIGNAL_LABELS).map(
                  ([k, label]) =>
                    html`<option value=${k} ?selected=${this.genConfig.type === k}>
                      ${label}
                    </option>`,
                )}
              </select>
            </div>

            <div class="sbus-popover-row">
              <label for="wsm-select-generator-level">Output Level (dBFS)</label>
              <select
                id="wsm-select-generator-level"
                name="generator-level-dbfs"
                aria-label="Generator Level (dBFS)"
                data-testid="select-generator-level"
                .value=${String(this.genConfig.levelDbFs)}
                @change=${(e: Event) =>
                  this.emit('generator-level-change', {
                    levelDbFs: Number((e.target as HTMLSelectElement).value),
                  })}
              >
                <option value="0" ?selected=${this.genConfig.levelDbFs === 0}>0 dBFS (Hot)</option>
                <option value="-3" ?selected=${this.genConfig.levelDbFs === -3}>-3 dBFS</option>
                <option value="-6" ?selected=${this.genConfig.levelDbFs === -6}>-6 dBFS</option>
                <option value="-12" ?selected=${this.genConfig.levelDbFs === -12}>-12 dBFS</option>
                <option value="-18" ?selected=${this.genConfig.levelDbFs === -18}>-18 dBFS</option>
                <option value="-24" ?selected=${this.genConfig.levelDbFs === -24}>-24 dBFS</option>
              </select>
            </div>

            ${
              this.audioInputMode === 'hardware'
                ? html`
                    <div class="sbus-popover-row">
                      <label for="wsm-select-generator-output">Hardware Output Channel</label>
                      <select
                        id="wsm-select-generator-output"
                        name="generator-output-channel"
                        aria-label="Generator Output Channel"
                        data-testid="select-generator-output-channel"
                        .value=${String(this.generatorOutputChannel)}
                        @change=${(e: Event) =>
                          this.emit('generator-output-change', {
                            outCh: Number((e.target as HTMLSelectElement).value),
                          })}
                      >
                        <option value="-1" ?selected=${this.generatorOutputChannel === -1}>
                          Out Ch 1+2
                        </option>
                        ${outputChannelIndices.map(
                          (ch) =>
                            html`<option
                              value=${String(ch)}
                              ?selected=${ch === this.generatorOutputChannel}
                            >
                              Out Ch ${ch + 1}
                            </option>`,
                        )}
                        <option value="-2" ?selected=${this.generatorOutputChannel === -2}>
                          Mute Out
                        </option>
                      </select>
                    </div>
                  `
                : nothing
            }
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-generator': WsmGenerator;
  }
}
