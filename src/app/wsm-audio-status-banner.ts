// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-audio-status-banner>` displaying hardware audio errors
 * and deferred/disconnected microphone recovery actions.
 */

import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('wsm-audio-status-banner')
/**
 * Top-level audio error / deferred hardware capture status banner.
 *
 * @fires retry-mic - Emitted when Retry Mic is clicked after an audio error.
 * @fires dismiss-error - Emitted when Dismiss is clicked on an audio error banner.
 * @fires resume-mic - Emitted when Resume Mic is clicked while hardware is deferred/paused.
 * @fires switch-simulator - Emitted when Demo Simulator is clicked from the hardware banner.
 */
export class WsmAudioStatusBanner extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    css`
      :host {
        display: block;
        flex-shrink: 0;
      }

      .audio-status-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 6px 12px;
        background: rgba(245, 158, 11, 0.14);
        border-bottom: 1px solid #f59e0b;
        font-size: 12px;
        color: #fef3c7;
      }

      .audio-status-banner.error {
        background: rgba(239, 68, 68, 0.16);
        border-bottom-color: #ef4444;
        color: #fee2e2;
      }

      .audio-status-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
    `,
  ];

  @property({ type: String })
  public errorText = '';

  @property({ type: Boolean })
  public hardwareStandby = false;

  @property({ type: String })
  public disconnectReason: 'launch' | 'manual' | 'auto-idle' = 'launch';

  @property({ type: Number })
  public autoReleaseMinutes = 5;

  private emit(name: string): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  protected render() {
    if (this.errorText) {
      return html`
        <div
          class="audio-status-banner error"
          role="alert"
          data-testid="audio-status-banner"
          data-doc-region="status-banner"
        >
          <span>${this.errorText}</span>
          <div class="audio-status-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-primary"
              @click=${() => this.emit('retry-mic')}
            >
              Retry Mic
            </button>
            <button type="button" class="sbus-btn" @click=${() => this.emit('dismiss-error')}>
              Dismiss
            </button>
          </div>
        </div>
      `;
    }

    if (!this.hardwareStandby) {
      return nothing;
    }

    return html`
      <div
        class="audio-status-banner"
        role="status"
        aria-live="polite"
        data-testid="audio-status-banner"
        data-doc-region="status-banner"
      >
        <span>
          ${
            this.disconnectReason === 'manual'
              ? html`Hardware audio capture is disconnected (OS mic released) — tap
                  <strong>Resume Mic</strong> or press <strong>Space</strong> to reconnect.`
              : this.disconnectReason === 'auto-idle'
                ? html`Hardware audio capture was auto-released after ${this.autoReleaseMinutes} min
                    paused — tap <strong>Resume Mic</strong> to reconnect.`
                : html`Microphone input is paused after launch — tap <strong>Resume Mic</strong> to
                    start live capture.`
          }
        </span>
        <div class="audio-status-actions">
          <button
            type="button"
            class="sbus-btn sbus-btn-primary"
            @click=${() => this.emit('resume-mic')}
          >
            ▶ Resume Mic
          </button>
          <button type="button" class="sbus-btn" @click=${() => this.emit('switch-simulator')}>
            Demo Simulator
          </button>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-audio-status-banner': WsmAudioStatusBanner;
  }
}
