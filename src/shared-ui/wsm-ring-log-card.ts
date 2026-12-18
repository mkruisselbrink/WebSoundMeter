// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared `<wsm-ring-log-card>` Lit custom element displaying detected feedback rings,
 * Mixer Watch culprit attribution, inline notch confirmation, and 1-tap Notch EQ insertion.
 */

import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import { formatFrequencyHzOrKhz } from './format.js';
import { wsmRingLogCss } from './ring-log.css.js';

/** Inline confirmation readout shown in Show Mode after applying a surgical Notch EQ cut. */
export interface NotchConfirmationNotice {
  readonly eqId: string;
  readonly summary: string;
}

@customElement('wsm-ring-log-card')
/**
 * Feedback Ring Log card component shared across Show sidebar, Mobile Show deck, and Tuning sidebar.
 *
 * @fires clear-ring-log - Dispatched when the user clicks Clear.
 * @fires apply-feedback-notch - Dispatched when the user clicks Notch EQ (`{ track }`).
 * @fires view-eq-in-tuning - Dispatched when the user clicks Tuning -> (`{ eqId }`).
 * @fires dismiss-notch-confirmation - Dispatched when the user dismisses the notch banner.
 */
export class WsmRingLogCard extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    wsmRingLogCss,
    css`
      :host {
        display: block;
        margin-bottom: var(--wsm-card-margin-bottom, 10px);
        border-top: var(--wsm-card-border-top, 1px solid var(--_sbus-border-subtle));
        padding-top: var(--wsm-card-padding-top, 8px);
        box-sizing: border-box;
      }

      :host(:first-child) {
        border-top: 0;
        padding-top: 0;
      }

      :host(:last-child) {
        margin-bottom: 0;
      }

      * {
        box-sizing: border-box;
      }

      .sbus-form-section {
        margin-bottom: 0;
        border-top: 0;
        padding-top: 2px;
      }

      .ring-log-list {
        max-height: var(--wsm-ring-log-max-height, 280px);
      }
    `,
  ];

  @property({ attribute: false })
  public feedbackRingLog: readonly DetectedFeedbackTrack[] = [];

  @property({ attribute: false })
  public lastNotchConfirmation: NotchConfirmationNotice | null = null;

  @property({ type: Boolean, attribute: 'can-view-eq-in-tuning' })
  public canViewEqInTuning = true;

  private emitClearRingLog(): void {
    this.dispatchEvent(new CustomEvent('clear-ring-log', { bubbles: true, composed: true }));
  }

  private emitApplyNotch(track: DetectedFeedbackTrack): void {
    this.dispatchEvent(
      new CustomEvent('apply-feedback-notch', {
        detail: { track },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitViewEqInTuning(eqId: string): void {
    this.dispatchEvent(
      new CustomEvent('view-eq-in-tuning', {
        detail: { eqId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitDismissNotchConfirmation(): void {
    this.dispatchEvent(
      new CustomEvent('dismiss-notch-confirmation', { bubbles: true, composed: true }),
    );
  }

  protected render() {
    return html`
      <div
        class="sbus-form-section card-ring-log"
        data-testid="card-feedback-ring-log"
        data-doc-region="show-ring-log"
      >
        <div class="sbus-form-section-title">
          <span>Feedback Ring Log (${this.feedbackRingLog.length})</span>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs"
            data-testid="btn-clear-ring-log"
            ?disabled=${this.feedbackRingLog.length === 0}
            @click=${() => this.emitClearRingLog()}
          >
            Clear
          </button>
        </div>

        ${
          this.lastNotchConfirmation
            ? html`
                <div
                  class="notch-confirm-banner"
                  role="status"
                  aria-live="polite"
                  data-testid="notch-confirm-banner"
                >
                  <span>${this.lastNotchConfirmation.summary}</span>
                  <span class="notch-confirm-actions">
                    ${
                      this.canViewEqInTuning
                        ? html`
                            <button
                              type="button"
                              class="sbus-btn sbus-btn-xs"
                              @click=${() =>
                                this.emitViewEqInTuning(this.lastNotchConfirmation!.eqId)}
                            >
                              Tuning →
                            </button>
                          `
                        : nothing
                    }
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      aria-label="Dismiss notch confirmation"
                      @click=${() => this.emitDismissNotchConfirmation()}
                    >
                      ×
                    </button>
                  </span>
                </div>
              `
            : nothing
        }
        ${
          this.feedbackRingLog.length === 0
            ? html`
                <div class="empty-ring-log" data-testid="empty-ring-log">
                  No acoustic feedback or narrowband ringing detected.
                </div>
              `
            : html`
                <div class="ring-log-list" data-testid="ring-log-list">
                  ${this.feedbackRingLog.map((track) => {
                    const icon =
                      track.state === 'feedback' ? '◆' : track.state === 'ringing' ? '▲' : '●';
                    const badgeClass =
                      track.state === 'feedback'
                        ? 'crit'
                        : track.state === 'ringing'
                          ? 'warn'
                          : 'hold';
                    const freqLabel = formatFrequencyHzOrKhz(track.frequencyHz);
                    const culprit = track.culprit;
                    const loopLabel =
                      track.loopLocation === 'in-mix'
                        ? 'In Mix'
                        : track.loopLocation === 'stage-only'
                          ? 'Stage Only'
                          : null;

                    return html`
                      <div class="ring-log-row" data-testid="ring-log-item-${track.id}">
                        <div class="ring-log-main">
                          <span class="ring-severity-badge ${badgeClass}">${icon}</span>
                          <div class="ring-text-col">
                            <div class="ring-freq-title">
                              <strong>${freqLabel}</strong>
                              <span class="ring-iso-tag">ISO ${track.isoBandLabel}</span>
                              ${
                                loopLabel
                                  ? html`<span class="ring-loop-tag">${loopLabel}</span>`
                                  : nothing
                              }
                            </div>
                            ${
                              culprit
                                ? html`
                                    <div class="ring-culprit-line">
                                      <span class="ring-culprit-pill">
                                        Culprit: ${culprit.channelName} · Ch
                                        ${culprit.channelIndex + 1} (${culprit.confidencePct}%)
                                      </span>
                                      ${
                                        culprit.runnerUpLabel
                                          ? html`<span class="ring-runner-up">
                                              also ${culprit.runnerUpLabel}
                                            </span>`
                                          : nothing
                                      }
                                    </div>
                                  `
                                : nothing
                            }
                            <div class="ring-meta-line">
                              <span>${track.musicalNote}</span>
                              <span>• +${track.prominenceDb.toFixed(1)} dB</span>
                              <span>• Q≈${Math.round(track.estimatedQ)}</span>
                            </div>
                            <div
                              class="ring-source-line"
                              style=${styleMap({ color: track.slotColor })}
                            >
                              • ${track.slotName}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          class="sbus-btn sbus-btn-xs btn-notch-eq"
                          data-testid="btn-notch-eq-${track.id}"
                          title="Insert or deepen surgical peaking notch in Virtual EQ for ${track.notchTargetLabel ?? track.slotName}"
                          @click=${() => this.emitApplyNotch(track)}
                        >
                          Notch EQ
                        </button>
                      </div>
                    `;
                  })}
                </div>
              `
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-ring-log-card': WsmRingLogCard;
  }
}
