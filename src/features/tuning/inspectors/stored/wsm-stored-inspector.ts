// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-stored-inspector>` rendering property controls for captured
 * or imported Stored Trace sources.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { SourceData } from '../../../../domain/sources/source-data.js';
import { wsmInspectorCss } from '../wsm-inspector.css.js';

@customElement('wsm-stored-inspector')
/**
 * Property inspector for a Stored Trace source inside `<wsm-tuning-sidebar>`.
 *
 * @fires export-stored-frd - Emitted when Export .FRD is clicked (`detail: { stored }`).
 * @fires delete-stored - Emitted when Delete is clicked (`detail: { id }`).
 * @fires update-stored - Emitted when name, gainOffsetDb, or delayOffsetMs changes (`detail: { id, partial }`).
 */
export class WsmStoredInspector extends LitElement {
  static styles = wsmInspectorCss;

  @property({ attribute: false })
  public stored?: SourceData;

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult | typeof nothing {
    const stored = this.stored;
    if (!stored) return nothing;

    return html`
      <div
        class="sbus-form-section"
        data-testid="inspector-stored-source"
        data-doc-region="stored-inspector"
      >
        <div class="sbus-form-section-title">
          <span>Stored Trace</span>
          <div class="wsm-insp-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              data-testid="btn-export-stored-frd"
              title="Export Magnitude + Phase trace as .frd file"
              @click=${() => this.emit('export-stored-frd', { stored })}
            >
              Export .FRD
            </button>
            <button
              type="button"
              class="sbus-btn sbus-btn-xs sbus-btn-danger"
              @click=${() => this.emit('delete-stored', { id: stored.id })}
            >
              Delete
            </button>
          </div>
        </div>

        <div class="sbus-xy-grid">
          <div class="sbus-mini-field full-width">
            <label for="wsm-stored-name">Trace Name</label>
            <input
              type="text"
              id="wsm-stored-name"
              name="stored-trace-name"
              aria-label="Stored Trace Name"
              .value=${stored.name}
              @input=${(e: Event) =>
                this.emit('update-stored', {
                  id: stored.id,
                  partial: { name: (e.target as HTMLInputElement).value },
                })}
            />
          </div>

          <div class="sbus-mini-field">
            <label for="wsm-stored-gain">Gain Offset (dB)</label>
            <input
              type="number"
              id="wsm-stored-gain"
              name="stored-gain-offset-db"
              step="0.5"
              aria-label="Stored Gain Offset (dB)"
              .value=${String(stored.gainOffsetDb)}
              @input=${(e: Event) =>
                this.emit('update-stored', {
                  id: stored.id,
                  partial: { gainOffsetDb: Number((e.target as HTMLInputElement).value) },
                })}
            />
          </div>

          <div class="sbus-mini-field">
            <label for="wsm-stored-delay">Delay Offset (ms)</label>
            <input
              type="number"
              id="wsm-stored-delay"
              name="stored-delay-offset-ms"
              step="0.1"
              aria-label="Stored Delay Offset (ms)"
              .value=${String(stored.delayOffsetMs)}
              @input=${(e: Event) =>
                this.emit('update-stored', {
                  id: stored.id,
                  partial: { delayOffsetMs: Number((e.target as HTMLInputElement).value) },
                })}
            />
          </div>
        </div>
        ${stored.notes ? html`<div class="sbus-insp-subtitle">${stored.notes}</div>` : nothing}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-stored-inspector': WsmStoredInspector;
  }
}
