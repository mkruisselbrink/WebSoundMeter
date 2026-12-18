// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar audio input routing, reference channel, pause/resume, and hardware
 * standby custom element (`<wsm-input-routing>`).
 */

import {
  renderAudioInterfaceIconSvg,
  renderChevronDownSvg,
  renderPauseIconSvg,
  renderPlayIconSvg,
  renderStopSquareIconSvg,
} from 'stagebus/ui/icons';
import { closePopoverById, syncAnchoredPopoverToggle } from 'stagebus/ui/popover';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { AudioDeviceOption } from '../../audio/hardware-audio-router.js';
import type { InputSourceMode } from '../../dsp/dsp-worker-protocol.js';
import { DEFAULT_AUTO_RELEASE_MINUTES } from '../../persistence/workspace-session.js';
import { wsmTopbarGroupCss } from './wsm-topbar.css.js';

@customElement('wsm-input-routing')
/**
 * Topbar transport and audio input routing group (`<wsm-input-routing>`).
 *
 * @fires input-source-select - Emitted when simulator/hardware input changes (`detail: { mode, deviceId }`).
 * @fires global-ref-change - Emitted when global reference channel changes (`detail: { refCh }`).
 * @fires toggle-pause - Emitted when pause/resume is clicked.
 * @fires disconnect-hardware - Emitted when Stop hardware button is clicked.
 * @fires auto-release-change - Emitted when auto-release minutes select changes (`detail: { minutes }`).
 */
export class WsmInputRouting extends LitElement {
  static styles = wsmTopbarGroupCss;

  @property({ type: String })
  public audioInputMode: InputSourceMode = 'simulator';

  @property({ attribute: false })
  public audioDevices: readonly AudioDeviceOption[] = [];

  @property({ type: String })
  public selectedDeviceId = '';

  @property({ type: String })
  public selectedDeviceLabel = '';

  @property({ type: Number })
  public availableChannels = 2;

  @property({ type: Number })
  public globalReferenceChannel = 1;

  @property({ type: Boolean })
  public isPaused = false;

  @property({ type: Boolean })
  public isHardwareDisconnected = false;

  @property({ type: Number })
  public autoReleaseMinutes = DEFAULT_AUTO_RELEASE_MINUTES;

  private summarizeInputParts(): {
    readonly deviceLabel: string;
    readonly suffixTag: string;
  } {
    if (this.audioInputMode === 'simulator') {
      return { deviceLabel: 'Demo Simulator', suffixTag: '' };
    }
    const matched = this.audioDevices.find((d) => d.deviceId === this.selectedDeviceId);
    const rawName = matched?.label || this.selectedDeviceLabel || 'Hardware Input';
    const cleanName = rawName.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (this.isHardwareDisconnected) {
      return { deviceLabel: cleanName, suffixTag: '· Off' };
    }
    const refTag =
      this.globalReferenceChannel === -1 ? 'Int Ref' : `Ref Ch${this.globalReferenceChannel + 1}`;
    return { deviceLabel: cleanName, suffixTag: `· ${refTag}` };
  }

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    const inputChannelIndices = Array.from({ length: this.availableChannels }, (_, i) => i);
    const hasSelectedDeviceInList =
      !this.selectedDeviceId || this.audioDevices.some((d) => d.deviceId === this.selectedDeviceId);

    const currentSelectValue =
      this.audioInputMode === 'simulator'
        ? 'simulator'
        : this.selectedDeviceId
          ? `hardware:${this.selectedDeviceId}`
          : 'hardware';

    const handleSelectChange = (e: Event) => {
      const val = (e.target as HTMLSelectElement).value;
      if (val === 'simulator') {
        this.emit('input-source-select', {
          mode: 'simulator' as InputSourceMode,
          deviceId: this.selectedDeviceId,
        });
      } else if (val.startsWith('hardware:')) {
        this.emit('input-source-select', {
          mode: 'hardware' as InputSourceMode,
          deviceId: val.slice('hardware:'.length),
        });
      } else {
        this.emit('input-source-select', {
          mode: 'hardware' as InputSourceMode,
          deviceId: '',
        });
      }
    };

    const { deviceLabel, suffixTag } = this.summarizeInputParts();
    const autoReleaseVal = this.autoReleaseMinutes ?? DEFAULT_AUTO_RELEASE_MINUTES;
    const pauseVariantClass = this.isPaused
      ? this.isHardwareDisconnected
        ? 'sbus-tb-standby'
        : 'sbus-tb-paused'
      : '';

    return html`
      <div class="sbus-topbar-zone" role="group" aria-label="Audio Input and Reference">
        ${
          this.audioInputMode === 'hardware'
            ? html`
                <div
                  class="sbus-split-pill wsm-transport-split"
                  role="group"
                  aria-label="Hardware Capture Transport"
                >
                  <button
                    type="button"
                    data-testid="btn-pause"
                    aria-pressed=${String(this.isPaused)}
                    aria-label=${
                      this.isHardwareDisconnected
                        ? 'Reconnect and resume live measurement'
                        : 'Pause or resume live measurement'
                    }
                    class="wsm-pause-pill ${pauseVariantClass}"
                    title=${
                      this.isHardwareDisconnected
                        ? 'Reconnect & Resume Live Capture (Space)'
                        : 'Pause / Freeze DSP — Keeps Hardware Stream Warm (Space)'
                    }
                    @click=${() => this.emit('toggle-pause')}
                  >
                    ${this.isPaused ? renderPlayIconSvg() : renderPauseIconSvg()}
                    <span class=${this.isPaused ? 'sbus-hide-below-narrow' : 'sbus-hide-below-wide'}
                      >${this.isPaused ? 'Resume' : 'Pause'}</span
                    >
                  </button>
                  <button
                    type="button"
                    class="wsm-stop-btn"
                    data-testid="btn-stop-hardware"
                    ?disabled=${this.isHardwareDisconnected}
                    aria-label="Stop and disconnect hardware microphone"
                    title=${
                      this.isHardwareDisconnected
                        ? 'Hardware Audio Disconnected (OS Mic Released)'
                        : 'Stop & Disconnect Hardware Audio — Releases OS Mic (Shift+Space)'
                    }
                    @click=${() => this.emit('disconnect-hardware')}
                  >
                    ${renderStopSquareIconSvg()}
                    <span class="sbus-hide-below-xlarge">Stop</span>
                  </button>
                </div>
              `
            : html`
                <button
                  type="button"
                  data-testid="btn-pause"
                  aria-pressed=${String(this.isPaused)}
                  aria-label="Pause or resume live measurement"
                  class="sbus-tb-pill wsm-pause-pill ${this.isPaused ? 'sbus-tb-paused' : ''}"
                  title="Pause / Resume Live Measurement (Space)"
                  @click=${() => this.emit('toggle-pause')}
                >
                  ${this.isPaused ? renderPlayIconSvg() : renderPauseIconSvg()}
                  <span class=${this.isPaused ? 'sbus-hide-below-narrow' : 'sbus-hide-below-wide'}
                    >${this.isPaused ? 'Resume' : 'Pause'}</span
                  >
                </button>
              `
        }

        <button
          type="button"
          class="sbus-tb-pill wsm-io-pill"
          data-testid="btn-io-popover"
          data-popover-trigger="wsm-io-popover"
          popovertarget="wsm-io-popover"
          aria-expanded="false"
          title="Configure Audio Input Source & Global Reference Channel"
        >
          ${renderAudioInterfaceIconSvg()}
          <span class="sbus-pill-val">${deviceLabel}</span>
          ${
            suffixTag
              ? html`<span class="wsm-io-ref-tag sbus-hide-below-narrow">${suffixTag}</span>`
              : nothing
          }
          ${renderChevronDownSvg()}
        </button>

        <div
          id="wsm-io-popover"
          popover="auto"
          class="sbus-popover"
          data-doc-region="io-popover"
          @toggle=${(ev: Event) => {
            syncAnchoredPopoverToggle(ev, this.renderRoot);
          }}
        >
          <div class="sbus-popover-title">Audio Input &amp; Reference</div>
          <div class="sbus-popover-grid">
            <div class="sbus-popover-row">
              <label for="wsm-select-input-mode">Audio Input Source</label>
              <select
                id="wsm-select-input-mode"
                name="audio-input-source"
                aria-label="Audio Input Source"
                data-testid="select-input-mode"
                .value=${currentSelectValue}
                @change=${handleSelectChange}
              >
                <option value="simulator" ?selected=${currentSelectValue === 'simulator'}>
                  Built-in Demo Simulator
                </option>
                <option value="hardware" ?selected=${currentSelectValue === 'hardware'}>
                  Hardware: Default Input Device
                </option>
                ${
                  !hasSelectedDeviceInList
                    ? html`<option
                        value=${`hardware:${this.selectedDeviceId}`}
                        ?selected=${currentSelectValue === `hardware:${this.selectedDeviceId}`}
                      >
                        Hardware: ${this.selectedDeviceLabel || 'Saved Input Device'}
                      </option>`
                    : nothing
                }
                ${this.audioDevices.map((d) => {
                  const optVal = `hardware:${d.deviceId}`;
                  return html`<option value=${optVal} ?selected=${currentSelectValue === optVal}>
                    Hardware: ${d.label}
                  </option>`;
                })}
              </select>
            </div>

            ${
              this.audioInputMode === 'hardware'
                ? html`
                    <div class="sbus-popover-row">
                      <label
                        for="wsm-select-ref-channel"
                        title="Global dual-FFT reference signal for transfer-function magnitude, phase, coherence, impulse deconvolution, and delay estimation"
                      >
                        Global Reference Channel
                      </label>
                      <select
                        id="wsm-select-ref-channel"
                        name="global-reference-channel"
                        aria-label="Global Reference Channel"
                        data-testid="select-ref-channel"
                        .value=${String(this.globalReferenceChannel)}
                        @change=${(e: Event) =>
                          this.emit('global-ref-change', {
                            refCh: Number((e.target as HTMLSelectElement).value),
                          })}
                      >
                        <option value="-1" ?selected=${this.globalReferenceChannel === -1}>
                          Internal Signal Generator
                        </option>
                        ${inputChannelIndices.map(
                          (ch) =>
                            html`<option
                              value=${String(ch)}
                              ?selected=${ch === this.globalReferenceChannel}
                            >
                              In Ch ${ch + 1} (Loopback / Mix Ref)
                            </option>`,
                        )}
                      </select>
                    </div>

                    <div class="sbus-popover-row">
                      <label
                        for="wsm-select-auto-release"
                        title="Automatically stop and release OS microphone capture if left Paused for this duration"
                      >
                        Auto-Release Mic When Paused
                      </label>
                      <select
                        id="wsm-select-auto-release"
                        name="auto-release-minutes"
                        aria-label="Auto-Release Mic When Paused"
                        data-testid="select-auto-release-minutes"
                        .value=${String(autoReleaseVal)}
                        @change=${(e: Event) =>
                          this.emit('auto-release-change', {
                            minutes: Number((e.target as HTMLSelectElement).value),
                          })}
                      >
                        <option value="0" ?selected=${autoReleaseVal === 0}>
                          Never (Keep Stream Warm)
                        </option>
                        <option value="2" ?selected=${autoReleaseVal === 2}>After 2 minutes</option>
                        <option value="5" ?selected=${autoReleaseVal === 5}>
                          After 5 minutes (Default)
                        </option>
                        <option value="10" ?selected=${autoReleaseVal === 10}>
                          After 10 minutes
                        </option>
                        <option value="30" ?selected=${autoReleaseVal === 30}>
                          After 30 minutes
                        </option>
                      </select>
                    </div>

                    <div class="sbus-popover-row">
                      <button
                        type="button"
                        class="sbus-tb-pill wsm-popover-full-btn ${
                          this.isHardwareDisconnected ? 'sbus-tb-primary' : ''
                        }"
                        data-testid="btn-popover-disconnect-hw"
                        @click=${() => {
                          if (this.isHardwareDisconnected) {
                            this.emit('toggle-pause');
                          } else {
                            this.emit('disconnect-hardware');
                          }
                          closePopoverById(this.renderRoot, 'wsm-io-popover');
                        }}
                      >
                        ${
                          this.isHardwareDisconnected
                            ? html`${renderPlayIconSvg()}
                                <span>Reconnect Audio Interface (Space)</span>`
                            : html`${renderStopSquareIconSvg()}
                                <span>Disconnect / Release OS Mic (Shift+Space)</span>`
                        }
                      </button>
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
    'wsm-input-routing': WsmInputRouting;
  }
}
