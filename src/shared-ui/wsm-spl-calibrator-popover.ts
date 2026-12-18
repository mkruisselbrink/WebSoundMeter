// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared `<wsm-spl-calibrator-popover>` Lit custom element for 94/114 dB pistonphone
 * and reference SPL meter matching across Tuning and Show views.
 */

import { positionPopoverFallback, toggleAnchoredPopover } from 'stagebus/ui/popover';
import { sbusControlsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { MeasurementPipelineConfig } from '../dsp/analyzer-pipeline.js';
import {
  type BroadbandLevelsSnapshot,
  type WeightingCurve,
  computeCalibratedSplOffsetDb,
} from '../dsp/weighting-meters.js';

@customElement('wsm-spl-calibrator-popover')
/**
 * Anchored SPL calibration popover shared between Live Measurement Inspector and Live Show Mics card.
 *
 * @fires update-measurement-config - Dispatched when SPL offset changes (`{ partial }`).
 */
export class WsmSplCalibratorPopover extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPopoverCss,
    css`
      :host {
        display: contents;
      }

      * {
        box-sizing: border-box;
      }

      .cal-pop-title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .cal-pop-close {
        min-inline-size: 28px;
        min-block-size: 28px;
        justify-content: center;
      }

      .cal-live-box {
        display: flex;
        justify-content: space-between;
        padding: 4px 7px;
        background: var(--_sbus-bg-input);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-sm, 3px);
        font-family: var(--_sbus-font-mono, monospace);
        font-size: 10.5px;
      }

      .cal-live-label {
        color: var(--_sbus-text-muted);
      }

      .cal-match-row {
        display: flex;
        gap: 5px;
      }

      .cal-match-input {
        flex: 1;
        min-width: 0;
      }

      .cal-pop-actions {
        grid-template-columns: 1fr 1fr 1fr;
      }
    `,
  ];

  @property({ type: String, attribute: 'popover-id' })
  public popoverId = 'wsm-spl-cal-popover';

  @property({ type: String, attribute: 'slot-name' })
  public slotName = '';

  @property({ type: Number, attribute: 'spl-offset-db' })
  public splOffsetDb = 100;

  @property({ attribute: false })
  public levels?: BroadbandLevelsSnapshot;

  @property({ type: String, attribute: 'spl-weighting' })
  public splWeighting: WeightingCurve = 'A';

  private anchorEl: HTMLElement | null = null;

  private get popoverEl(): HTMLElement | null {
    return this.renderRoot.querySelector('[popover]') as HTMLElement | null;
  }

  /** Toggles the native popover anchored to `anchorEl` across Shadow DOM boundaries. */
  public toggle(anchorEl: HTMLElement): void {
    this.anchorEl = anchorEl;
    const pop = this.popoverEl;
    if (!pop) return;
    if (typeof pop.showPopover === 'function' && typeof pop.hidePopover === 'function') {
      toggleAnchoredPopover(anchorEl, pop);
      return;
    }
    toggleAnchoredPopover(anchorEl, pop, !pop.hasAttribute('data-open'));
  }

  /** Programmatically closes the popover and restores trigger `aria-expanded` state. */
  public close(): void {
    toggleAnchoredPopover(this.anchorEl, this.popoverEl, false);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.popoverEl?.removeAttribute('data-open');
    this.anchorEl?.setAttribute('aria-expanded', 'false');
    this.anchorEl = null;
  }

  private emitOffsetUpdate(splOffsetDb: number): void {
    const partial: Partial<MeasurementPipelineConfig> = { splOffsetDb };
    this.dispatchEvent(
      new CustomEvent('update-measurement-config', {
        detail: { partial },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleToggle(ev: Event): void {
    const popoverEl = ev.currentTarget as HTMLElement | null;
    if (!popoverEl) return;
    const newState = (ev as ToggleEvent).newState;
    const isOpen = newState ? newState === 'open' : popoverEl.hasAttribute('data-open');
    popoverEl.toggleAttribute('data-open', isOpen);
    this.anchorEl?.setAttribute('aria-expanded', String(isOpen));
    if (isOpen && this.anchorEl) {
      positionPopoverFallback(this.anchorEl, popoverEl);
    }
  }

  private applyMatch(refDb: number): void {
    const nextOffset = computeCalibratedSplOffsetDb(this.levels, refDb, this.splWeighting);
    if (nextOffset !== null) {
      this.emitOffsetUpdate(nextOffset);
      this.close();
    }
  }

  protected render() {
    const curve: WeightingCurve = this.splWeighting ?? 'A';
    const currentFastDb = this.levels ? this.levels.levelsDb[curve].Fast : -40.0;
    const uncalDb = this.levels ? currentFastDb - this.levels.splOffsetDb : -140.0;
    const hasSignal = Number.isFinite(uncalDb) && uncalDb >= -110;
    const refInputId = `${this.popoverId}-ref-spl`;

    return html`
      <div
        id=${this.popoverId}
        popover="auto"
        class="sbus-popover"
        data-doc-region="cal-popover"
        @click=${(e: Event) => e.stopPropagation()}
        @toggle=${(ev: Event) => this.handleToggle(ev)}
      >
        <div class="sbus-popover-title cal-pop-title">
          <span>SPL Calibration · ${this.slotName}</span>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs cal-pop-close"
            aria-label="Close SPL Calibration"
            data-testid="btn-close-spl-cal-popover"
            @click=${() => this.close()}
          >
            ×
          </button>
        </div>
        <div class="sbus-popover-grid">
          <div class="cal-live-box">
            <span class="cal-live-label">Live (${curve}·Fast)</span>
            <strong
              style=${styleMap({
                color: hasSignal ? 'var(--_sbus-accent-bright)' : 'var(--_sbus-text-muted)',
              })}
            >
              ${
                hasSignal
                  ? `${currentFastDb.toFixed(1)} dB${curve} (${uncalDb.toFixed(1)} dBFS)`
                  : 'No live signal'
              }
            </strong>
          </div>

          <div class="sbus-popover-row">
            <label for="${this.popoverId}-offset">
              0 dBFS Full-Scale SPL (dB) — shifts SPL &amp; Leq only
            </label>
            <input
              type="number"
              id="${this.popoverId}-offset"
              name="${this.popoverId}-offset"
              step="0.5"
              aria-label="0 dBFS SPL Offset for ${this.slotName}"
              .value=${String(this.splOffsetDb)}
              @change=${(e: Event) => {
                const v = parseFloat((e.target as HTMLInputElement).value);
                if (Number.isFinite(v)) this.emitOffsetUpdate(v);
              }}
            />
          </div>

          <div class="sbus-popover-row">
            <label for=${refInputId}> Match Calibrator / Reference Meter (dB${curve}) </label>
            <div class="cal-match-row">
              <input
                type="number"
                id=${refInputId}
                name=${refInputId}
                step="0.5"
                value="94"
                aria-label="Reference SPL Level dB"
                class="cal-match-input"
              />
              <button
                type="button"
                class="sbus-btn sbus-btn-primary"
                ?disabled=${!hasSignal}
                title="Set SPL Offset so current live signal reads this exact dB SPL"
                @click=${(e: Event) => {
                  const container = (e.currentTarget as HTMLElement).parentElement;
                  const inp = container?.querySelector('input') as HTMLInputElement | null;
                  const refVal = parseFloat(inp?.value ?? '94');
                  if (Number.isFinite(refVal)) this.applyMatch(refVal);
                }}
              >
                Match Live
              </button>
            </div>
          </div>

          <div class="sbus-popover-actions cal-pop-actions">
            <button
              type="button"
              class="sbus-btn"
              ?disabled=${!hasSignal}
              title="Calibrate to 94.0 dB SPL pistonphone"
              @click=${() => this.applyMatch(94.0)}
            >
              94 dB Cal
            </button>
            <button
              type="button"
              class="sbus-btn"
              ?disabled=${!hasSignal}
              title="Calibrate to 114.0 dB SPL high-level pistonphone"
              @click=${() => this.applyMatch(114.0)}
            >
              114 dB Cal
            </button>
            <button
              type="button"
              class="sbus-btn"
              title="Reset SPL Offset to default (0 dBFS = 100 dB SPL)"
              @click=${() => {
                this.emitOffsetUpdate(100.0);
                this.close();
              }}
            >
              Reset 100
            </button>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-spl-calibrator-popover': WsmSplCalibratorPopover;
  }
}
