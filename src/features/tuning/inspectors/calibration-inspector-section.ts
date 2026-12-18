// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Microphone calibration selector and upload section for Live Measurement slots.
 */

import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';
import type { StoredCalibrationFile } from '../../../persistence/session-storage.js';

/** Renders the saved microphone calibration curve selector, quick upload, and delete button. */
export function renderCalibrationSelectorSection(params: {
  readonly savedCalibrations: readonly StoredCalibrationFile[];
  readonly activeCalibrationId: string;
  readonly onSelectCalibration?: (calibrationId: string | null) => void;
  readonly onDeleteCalibration?: (calibrationId: string) => void;
  readonly onCalibrationUpload?: (e: Event) => void;
}): TemplateResult {
  const {
    savedCalibrations,
    activeCalibrationId,
    onSelectCalibration,
    onDeleteCalibration,
    onCalibrationUpload,
  } = params;

  return html`
    <div class="sbus-mini-field full-width">
      <label for="wsm-calibration-curve">Mic Calibration Curve</label>
      <div style="display:flex;gap:4px;align-items:center;">
        <select
          id="wsm-calibration-curve"
          name="mic-calibration-curve"
          style="flex:1;min-width:0;"
          aria-label="Saved Mic Calibration Curve"
          data-testid="select-calibration-curve"
          .value=${activeCalibrationId}
          @change=${(e: Event) => {
            const val = (e.target as HTMLSelectElement).value || null;
            onSelectCalibration?.(val);
          }}
        >
          <option value="">None (Flat / Uncalibrated)</option>
          ${savedCalibrations.map(
            (cal) =>
              html`<option value=${cal.id} ?selected=${cal.id === activeCalibrationId}>
                ${cal.name} (${cal.pointCount} pts)
              </option>`,
          )}
        </select>
        ${
          onCalibrationUpload
            ? html`
                <input
                  type="file"
                  id="wsm-calibration-upload"
                  name="mic-calibration-file"
                  aria-label="Mic Calibration File"
                  accept=".cal,.txt,.frd"
                  tabindex="-1"
                  aria-hidden="true"
                  style="display:none;"
                  @change=${onCalibrationUpload}
                />
                <button
                  type="button"
                  class="sbus-btn sbus-btn-xs"
                  title="Upload a .cal, .txt, or .frd microphone calibration file"
                  @click=${(e: Event) => {
                    const btn = e.currentTarget as HTMLButtonElement;
                    const inp = btn.parentElement?.querySelector(
                      '#wsm-calibration-upload',
                    ) as HTMLInputElement | null;
                    inp?.click();
                  }}
                >
                  Upload…
                </button>
              `
            : nothing
        }
        ${
          activeCalibrationId
            ? html`
                <button
                  type="button"
                  class="sbus-btn sbus-btn-xs sbus-btn-danger"
                  title="Delete selected calibration curve"
                  @click=${() => onDeleteCalibration?.(activeCalibrationId)}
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
