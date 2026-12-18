// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-patch-presets>` managing saved Mixer Watch patch preset
 * selection, updating, deletion, and new preset creation.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { MixerPatchLibraryState } from '../../domain/mixer-watch/model.js';
import { wsmMixerWatchModalCss } from './wsm-mixer-watch-modal.css.js';

function isImeComposingEnter(ev: KeyboardEvent): boolean {
  return ev.isComposing || ev.keyCode === 229;
}

@customElement('wsm-patch-presets')
/**
 * Named patch preset selector and save form inside `<wsm-mixer-watch-modal>`.
 *
 * @fires select-preset - Emitted when the preset selector changes (`detail: { profileId }`).
 * @fires update-active-preset - Emitted when Update is clicked.
 * @fires delete-active-preset - Emitted when Delete is clicked.
 * @fires draft-name-change - Emitted when draft preset name input changes (`detail: { name }`).
 * @fires save-new-preset - Emitted when saving a new preset (`detail: { name }`).
 */
export class WsmPatchPresets extends LitElement {
  static styles = wsmMixerWatchModalCss;

  @property({ type: String })
  public activeProfileId: string | null = null;

  @property({ type: String })
  public affinityProfileId: string | null = null;

  @property({ attribute: false })
  public library: MixerPatchLibraryState = { version: 1, profiles: [], deviceAffinity: {} };

  @property({ type: String })
  public draftPresetName = '';

  private emit<T>(name: string, detail?: T): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  protected render(): TemplateResult {
    const activeProfile = this.activeProfileId
      ? (this.library.profiles.find((p) => p.id === this.activeProfileId) ?? null)
      : null;

    return html`
      <div class="sbus-mini-field">
        <label for="wsm-mixer-watch-preset">Saved Input Patch Preset</label>
        <div class="mixer-preset-select-row">
          <select
            id="wsm-mixer-watch-preset"
            name="mixer-watch-preset"
            data-testid="select-mixer-watch-preset"
            class="mixer-preset-select"
            .value=${this.activeProfileId ?? ''}
            @change=${(e: Event) => {
              const id = (e.target as HTMLSelectElement).value || null;
              this.emit('select-preset', { profileId: id });
            }}
          >
            <option value="" ?selected=${!this.activeProfileId}>Custom / Unsaved Patch</option>
            ${this.library.profiles.map(
              (prof) => html`
                <option value=${prof.id} ?selected=${prof.id === this.activeProfileId}>
                  ${prof.name}${
                    this.affinityProfileId === prof.id
                      ? ' ★ Device Default'
                      : prof.lastDeviceLabel
                        ? ` (${prof.lastDeviceLabel})`
                        : ''
                  }
                </option>
              `,
            )}
          </select>
          ${
            activeProfile
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    title="Save current channel names & settings back into '${activeProfile.name}'"
                    @click=${() => this.emit('update-active-preset')}
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs sbus-btn-danger"
                    title="Delete preset '${activeProfile.name}'"
                    @click=${() => this.emit('delete-active-preset')}
                  >
                    ×
                  </button>
                `
              : nothing
          }
        </div>
      </div>

      <div class="sbus-mini-field full-width">
        <form
          class="mixer-preset-save-form"
          aria-label="Save New Mixer Input Patch Preset"
          @submit=${(e: Event) => {
            e.preventDefault();
            const trimmed = this.draftPresetName.trim();
            if (trimmed) {
              this.emit('save-new-preset', { name: trimmed });
            }
          }}
        >
          <label for="wsm-mixer-preset-name" class="label-muted mixer-save-label">
            Save Patch As:
          </label>
          <input
            type="text"
            id="wsm-mixer-preset-name"
            name="mixer-preset-name"
            data-testid="input-mixer-preset-name"
            placeholder="e.g. Festival Headliner Vox, Sunday Lavs…"
            maxlength="48"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            enterkeyhint="done"
            .value=${this.draftPresetName}
            @input=${(e: Event) =>
              this.emit('draft-name-change', { name: (e.target as HTMLInputElement).value })}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (isImeComposingEnter(e)) return;
                const trimmed = this.draftPresetName.trim();
                if (trimmed) this.emit('save-new-preset', { name: trimmed });
              }
            }}
          />
          <button
            type="submit"
            class="sbus-btn sbus-btn-primary"
            data-testid="btn-save-mixer-preset"
          >
            Save Preset
          </button>
        </form>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-patch-presets': WsmPatchPresets;
  }
}
