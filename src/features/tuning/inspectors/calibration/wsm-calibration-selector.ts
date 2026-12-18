// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-calibration-selector>` managing saved microphone calibration
 * selection, `.cal`/`.frd` upload, and removal.
 */

import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { StoredCalibrationFile } from '../../../../persistence/session-storage.js';
import { wsmInspectorCss } from '../wsm-inspector.css.js';

@customElement('wsm-calibration-selector')
/**
 * Microphone calibration curve selector row inside `<wsm-live-inspector>`.
 *
 * @fires select-calibration - Emitted when saved curve changes (`detail: { calibrationId }`).
 * @fires delete-calibration - Emitted when Remove is clicked (`detail: { calibrationId }`).
 * @fires upload-calibration - Emitted when a calibration file is picked (`detail: { file }`).
 */
export class WsmCalibrationSelector extends LitElement {
  static styles = [
    ...wsmInspectorCss,
    css`
      :host {
        display: contents;
      }
    `,
  ];

  @property({ attribute: false })
  public savedCalibrations: readonly StoredCalibrationFile[] = [];

  @property({ type: String })
  public activeCalibrationId = '';

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    return html`
      <div class="sbus-mini-field full-width">
        <label for="wsm-calibration-curve">Mic Calibration Curve</label>
        <div class="wsm-cal-row">
          <select
            id="wsm-calibration-curve"
            name="mic-calibration-curve"
            class="wsm-cal-select"
            aria-label="Saved Mic Calibration Curve"
            data-testid="select-calibration-curve"
            .value=${this.activeCalibrationId}
            @change=${(e: Event) => {
              const val = (e.target as HTMLSelectElement).value || null;
              this.emit('select-calibration', { calibrationId: val });
            }}
          >
            <option value="">None (Flat / Uncalibrated)</option>
            ${this.savedCalibrations.map(
              (cal) =>
                html`<option value=${cal.id} ?selected=${cal.id === this.activeCalibrationId}>
                  ${cal.name} (${cal.pointCount} pts)
                </option>`,
            )}
          </select>
          <input
            type="file"
            id="wsm-calibration-upload"
            name="mic-calibration-file"
            aria-label="Mic Calibration File"
            accept=".cal,.txt,.frd"
            tabindex="-1"
            aria-hidden="true"
            class="wsm-file-hidden"
            @change=${(e: Event) => {
              const input = e.target as HTMLInputElement;
              const file = input.files?.[0];
              if (file) {
                this.emit('upload-calibration', { file });
              }
              input.value = '';
            }}
          />
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            title="Upload a .cal, .txt, or .frd microphone calibration file"
            @click=${() => {
              const inp = this.renderRoot.querySelector(
                '#wsm-calibration-upload',
              ) as HTMLInputElement | null;
              inp?.click();
            }}
          >
            Upload…
          </button>
          ${
            this.activeCalibrationId
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs sbus-btn-danger"
                    title="Delete selected calibration curve"
                    @click=${() =>
                      this.emit('delete-calibration', { calibrationId: this.activeCalibrationId })}
                  >
                    Remove
                  </button>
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
    'wsm-calibration-selector': WsmCalibrationSelector;
  }
}
