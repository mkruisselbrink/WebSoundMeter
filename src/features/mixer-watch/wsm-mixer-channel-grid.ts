// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-mixer-channel-grid>` rendering the multi-channel Mixer Watch
 * patch matrix, live signal/hot LED indicators, batch selectors, and channel labels.
 */

import { LitElement, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  MAX_MIXER_WATCH_CHANNELS,
  type MixerWatchChannelConfig,
} from '../../domain/mixer-watch/model.js';
import { wsmMixerWatchModalCss } from './wsm-mixer-watch-modal.css.js';

function isImeComposingEnter(ev: KeyboardEvent): boolean {
  return ev.isComposing || ev.keyCode === 229;
}

@customElement('wsm-mixer-channel-grid')
/**
 * Watched console channel matrix and LED meter strip inside `<wsm-mixer-watch-modal>`.
 *
 * @fires update-channels - Emitted when channel watch checkboxes or names change (`detail: { channels }`).
 */
export class WsmMixerChannelGrid extends LitElement {
  static styles = wsmMixerWatchModalCss;

  @property({ attribute: false })
  public rows: readonly MixerWatchChannelConfig[] = [];

  @property({ type: Number })
  public enabledCount = 0;

  @property({ attribute: false })
  public channelLevelsDbFs: Readonly<Record<number, number>> = {};

  private applyBatchSelection(predicate: (idx: number) => boolean): void {
    let count = 0;
    const next = this.rows.map((row) => {
      let enabled = predicate(row.channelIndex);
      if (enabled) {
        if (count >= MAX_MIXER_WATCH_CHANNELS) {
          enabled = false;
        } else {
          count++;
        }
      }
      return { ...row, enabled };
    });
    this.emitChannels(next);
  }

  private toggleSingleChannel(idx: number, checked: boolean): void {
    if (checked && this.enabledCount >= MAX_MIXER_WATCH_CHANNELS) {
      return;
    }
    const next = this.rows.map((r) => (r.channelIndex === idx ? { ...r, enabled: checked } : r));
    this.emitChannels(next);
  }

  private renameSingleChannel(idx: number, rawName: string): void {
    const clean = rawName.trim() || `Ch ${idx + 1}`;
    const next = this.rows.map((r) => (r.channelIndex === idx ? { ...r, name: clean } : r));
    this.emitChannels(next);
  }

  private emitChannels(channels: readonly MixerWatchChannelConfig[]): void {
    this.dispatchEvent(
      new CustomEvent('update-channels', {
        detail: { channels },
        bubbles: true,
        composed: true,
      }),
    );
  }

  protected render(): TemplateResult {
    return html`
      <div class="mixer-channel-matrix-head">
        <div class="mixer-matrix-legend-col">
          <span class="label-muted">
            Watched Stage Inputs (${this.enabledCount}/${MAX_MIXER_WATCH_CHANNELS} max) — uncheck DI
            / playback channels
          </span>
          <div class="mixer-led-legend" aria-label="Signal LED Legend">
            <span><span class="mixer-ch-led sig" aria-hidden="true"></span> Signal</span>
            <span>
              <span class="mixer-ch-led hot" aria-hidden="true"></span> Hot &gt; −12 dBFS
            </span>
            <span><span class="mixer-ch-led" aria-hidden="true"></span> Silent</span>
          </div>
        </div>
        <div class="mixer-batch-btns">
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            @click=${() => this.applyBatchSelection((i) => i < 4)}
          >
            Ch 1–4
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            @click=${() => this.applyBatchSelection((i) => i < 16)}
          >
            Ch 1–16
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            title="Enable channels currently showing audio above -58 dBFS"
            @click=${() =>
              this.applyBatchSelection((i) => (this.channelLevelsDbFs[i] ?? -120) > -58)}
          >
            Watch Active
          </button>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            @click=${() => this.applyBatchSelection(() => false)}
          >
            Clear
          </button>
        </div>
      </div>

      <div class="mixer-channel-grid">
        ${this.rows.map((row) => {
          const idx = row.channelIndex;
          const db = this.channelLevelsDbFs[idx] ?? -120;
          const isSignal = db > -60;
          const isHot = db > -12;
          const checkId = `wsm-mw-ch-en-${idx}`;
          const nameId = `wsm-mw-ch-name-${idx}`;
          const disableNewCheck = !row.enabled && this.enabledCount >= MAX_MIXER_WATCH_CHANNELS;

          return html`
            <div class="mixer-ch-row ${row.enabled ? 'watched' : ''}">
              <input
                type="checkbox"
                id=${checkId}
                name=${checkId}
                .checked=${row.enabled}
                ?disabled=${disableNewCheck}
                @change=${(e: Event) =>
                  this.toggleSingleChannel(idx, (e.target as HTMLInputElement).checked)}
              />
              <label for=${checkId} class="mixer-ch-num">Ch ${idx + 1}</label>
              <span
                class="mixer-ch-led ${isHot ? 'hot' : isSignal ? 'sig' : ''}"
                role="img"
                aria-label=${
                  isHot
                    ? `Hot signal ${db.toFixed(1)} dBFS`
                    : isSignal
                      ? `Signal present ${db.toFixed(1)} dBFS`
                      : 'Silent'
                }
                title=${isSignal ? `${db.toFixed(1)} dBFS` : 'Silent'}
              ></span>
              <label for=${nameId} class="sbus-sr-only"> Channel ${idx + 1} Label </label>
              <input
                type="text"
                id=${nameId}
                name=${nameId}
                class="mixer-ch-name-input"
                maxlength="32"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                enterkeyhint="done"
                .value=${row.name}
                @change=${(e: Event) =>
                  this.renameSingleChannel(idx, (e.target as HTMLInputElement).value)}
                @keydown=${(e: KeyboardEvent) => {
                  if (e.key === 'Enter') {
                    if (isImeComposingEnter(e)) return;
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
            </div>
          `;
        })}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-mixer-channel-grid': WsmMixerChannelGrid;
  }
}
