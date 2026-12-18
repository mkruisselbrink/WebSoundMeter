// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared `<wsm-spl-config-popover>` Lit custom element for SPL frequency weighting (A/C/Z)
 * and meter integration time (Fast/Slow/Impulse/Leq) across Topbar and Mobile Show views.
 */

import { positionPopoverFallback, toggleAnchoredPopover } from 'stagebus/ui/popover';
import { sbusControlsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { MeterIntegrationTime, WeightingCurve } from '../dsp/weighting-meters.js';

@customElement('wsm-spl-config-popover')
/**
 * Anchored SPL configuration popover shared by Topbar SPL meter and Mobile Show scoreboard.
 *
 * @fires spl-weighting-change - Dispatched when frequency weighting changes (`{ weighting }`).
 * @fires spl-time-change - Dispatched when integration time changes (`{ time }`).
 */
export class WsmSplConfigPopover extends LitElement {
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
    `,
  ];

  @property({ type: String, attribute: 'spl-weighting' })
  public splWeighting: WeightingCurve = 'A';

  @property({ type: String, attribute: 'spl-time' })
  public splTime: MeterIntegrationTime = 'Fast';

  private anchorEl: HTMLElement | null = null;

  private get popoverEl(): HTMLElement | null {
    return this.renderRoot.querySelector('[popover]') as HTMLElement | null;
  }

  /** Toggles the SPL configuration popover anchored to `anchorEl`. */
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

  protected render() {
    return html`
      <div
        id="wsm-spl-popover"
        popover="auto"
        class="sbus-popover"
        data-doc-region="spl-popover"
        @toggle=${(ev: Event) => this.handleToggle(ev)}
      >
        <div class="sbus-popover-title">SPL Meter Configuration</div>
        <div class="sbus-popover-grid">
          <div class="sbus-popover-row">
            <label for="wsm-select-spl-weighting">Frequency Weighting</label>
            <select
              id="wsm-select-spl-weighting"
              name="spl-weighting"
              aria-label="SPL Weighting"
              data-testid="select-spl-weighting"
              .value=${this.splWeighting}
              @change=${(e: Event) => {
                const weighting = (e.target as HTMLSelectElement).value as WeightingCurve;
                this.dispatchEvent(
                  new CustomEvent('spl-weighting-change', {
                    detail: { weighting },
                    bubbles: true,
                    composed: true,
                  }),
                );
              }}
            >
              <option value="A" ?selected=${this.splWeighting === 'A'}>A-Weighting (dBA)</option>
              <option value="C" ?selected=${this.splWeighting === 'C'}>C-Weighting (dBC)</option>
              <option value="Z" ?selected=${this.splWeighting === 'Z'}>
                Z-Weighting / Flat (dBZ)
              </option>
            </select>
          </div>

          <div class="sbus-popover-row">
            <label for="wsm-select-spl-time">Integration Time</label>
            <select
              id="wsm-select-spl-time"
              name="spl-integration-time"
              aria-label="SPL Integration Time"
              .value=${this.splTime}
              @change=${(e: Event) => {
                const time = (e.target as HTMLSelectElement).value as MeterIntegrationTime;
                this.dispatchEvent(
                  new CustomEvent('spl-time-change', {
                    detail: { time },
                    bubbles: true,
                    composed: true,
                  }),
                );
              }}
            >
              <option value="Fast" ?selected=${this.splTime === 'Fast'}>Fast (125 ms)</option>
              <option value="Slow" ?selected=${this.splTime === 'Slow'}>Slow (1 s)</option>
              <option value="Impulse" ?selected=${this.splTime === 'Impulse'}>
                Impulse (35 ms)
              </option>
              <option value="Leq" ?selected=${this.splTime === 'Leq'}>Leq</option>
            </select>
          </div>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-spl-config-popover': WsmSplConfigPopover;
  }
}
