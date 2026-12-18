// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded `<wsm-eq-inspector>` Lit custom element wrapping `<sbus-dsp-chain-editor>`
 * for Virtual Parametric EQ & Crossover sources.
 */

import 'stagebus/define/sbus-dsp-chain-editor';
import type {
  DspPatchEventDetail,
  EqBandPatchEventDetail,
  EqBandRemoveEventDetail,
} from 'stagebus/audio-ui/dsp-chain-editor';
import type { BiquadSpec, ParametricEqBand } from 'stagebus/dsp';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  type EqualizerSourceConfig,
  type SourceDspPatch,
  resolveEqDspConfig,
} from '../../../../domain/sources/eq-source.js';
import type { SourceData } from '../../../../domain/sources/source-data.js';
import { wsmRingLogCss } from '../../../../shared-ui/ring-log.css.js';

const WSM_EQ_DSP_TEST_IDS = {
  gainDb: 'eq-dsp-gain',
  delayMs: 'eq-dsp-delay',
  invertPolarity: 'eq-dsp-polarity',
  muted: 'eq-dsp-muted',
  hpfTopology: 'eq-hpf-topology',
  hpfFrequency: 'eq-hpf-freq',
  lpfTopology: 'eq-lpf-topology',
  lpfFrequency: 'eq-lpf-freq',
  addEqBand: 'btn-add-eq-band',
  eqBandCardPrefix: 'eq-band-',
} as const;

/** Callback handlers for Virtual EQ inspector actions. */
export interface EqInspectorHandlers {
  readonly onRename?: (eqId: string, name: string) => void;
  readonly onExportFrd?: (eqId: string) => void;
  readonly onAutoFlatten: (eqId: string) => void;
  readonly onTargetSourceChange: (eqId: string, targetSourceId: string | null) => void;
  readonly onUpdateEqBand: (eqId: string, bandIdx: number, partial: Partial<BiquadSpec>) => void;
  readonly onUpdateEqDsp?: (eqId: string, patch: SourceDspPatch, txKey?: string) => void;
  readonly onAfterAddBand?: () => void;
  readonly onDelete?: (eqId: string) => void;
}

@customElement('wsm-eq-inspector')
/** Property inspector web component for Virtual Parametric EQ & Crossover sources. */
export class WsmEqInspector extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    wsmRingLogCss,
    css`
      :host {
        display: block;
        box-sizing: border-box;
      }

      * {
        box-sizing: border-box;
      }

      .wsm-eq-muted-badge {
        display: inline-flex;
        align-items: center;
        padding: 1px 5px;
        border-radius: 3px;
        font-size: 9.5px;
        font-weight: 700;
        background: rgba(245, 158, 11, 0.2);
        border: 1px solid #f59e0b;
        color: #fbbf24;
        flex-shrink: 0;
      }

      .wsm-eq-title-wrap {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }

      .wsm-eq-title-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .wsm-eq-title-actions {
        display: flex;
        gap: 4px;
        flex-shrink: 0;
      }

      .wsm-eq-field-gap {
        margin-bottom: 6px;
      }

      .wsm-eq-flatten-row {
        margin-bottom: 8px;
      }

      .wsm-eq-flatten-btn {
        width: 100%;
        justify-content: center;
      }

      .wsm-eq-muted-banner {
        margin-bottom: 8px;
      }
    `,
  ];

  @property({ attribute: false })
  public eq: EqualizerSourceConfig | null = null;

  @property({ attribute: false })
  public allSources: readonly SourceData[] = [];

  @property({ attribute: false })
  public handlers: EqInspectorHandlers | null = null;

  private pendingScrollToLastBand = false;

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.pendingScrollToLastBand && changed.has('eq')) {
      this.pendingScrollToLastBand = false;
      void this.scrollLastEqBandIntoView();
    }
  }

  private async scrollLastEqBandIntoView(): Promise<void> {
    const editor = this.renderRoot.querySelector('sbus-dsp-chain-editor') as
      (HTMLElement & { updateComplete: Promise<boolean> }) | null;
    if (!editor) return;
    await editor.updateComplete;
    const cards = editor.shadowRoot?.querySelectorAll('[data-testid^="eq-band-"]');
    const last = cards?.[cards.length - 1] as HTMLElement | undefined;
    last?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }

  protected render() {
    const eq = this.eq;
    const handlers = this.handlers;
    if (!eq || !handlers) return nothing;

    const candidateTargets = this.allSources.filter(
      (s) => s.kind === 'measurement' || s.kind === 'stored',
    );
    const dsp = resolveEqDspConfig(eq);

    return html`
      <div
        class="sbus-form-section"
        data-testid="inspector-eq-source"
        data-doc-region="eq-inspector"
      >
        <div class="sbus-form-section-title">
          <span class="wsm-eq-title-wrap">
            <span class="wsm-eq-title-text">${eq.name}</span>
            ${
              dsp.muted
                ? html`<span class="wsm-eq-muted-badge" data-testid="eq-muted-badge">MUTED</span>`
                : nothing
            }
          </span>
          <div class="wsm-eq-title-actions">
            ${
              handlers.onExportFrd
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      data-testid="btn-export-eq-frd"
                      title="Export Virtual EQ Magnitude + Phase trace as .frd file"
                      @click=${() => handlers.onExportFrd?.(eq.id)}
                    >
                      Export .FRD
                    </button>
                  `
                : nothing
            }
            ${
              handlers.onDelete
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs sbus-btn-danger"
                      @click=${() => handlers.onDelete?.(eq.id)}
                    >
                      Delete
                    </button>
                  `
                : nothing
            }
          </div>
        </div>

        ${
          handlers.onRename
            ? html`
                <div class="sbus-field-row wsm-eq-field-gap">
                  <label class="sbus-field-label" for="wsm-eq-name">Trace Name</label>
                  <input
                    type="text"
                    id="wsm-eq-name"
                    name="eq-trace-name"
                    aria-label="Virtual EQ Trace Name"
                    data-testid="input-eq-name"
                    .value=${eq.name}
                    @input=${(e: Event) =>
                      handlers.onRename?.(eq.id, (e.target as HTMLInputElement).value)}
                  />
                </div>
              `
            : nothing
        }

        <div class="sbus-field-row wsm-eq-field-gap">
          <label class="sbus-field-label" for="wsm-eq-target-source">
            Apply Virtual EQ To Source
          </label>
          <select
            id="wsm-eq-target-source"
            name="eq-target-source"
            aria-label="Apply Virtual EQ To Source"
            .value=${eq.targetSourceId ?? ''}
            @change=${(e: Event) => {
              const targetSourceId = (e.target as HTMLSelectElement).value || null;
              handlers.onTargetSourceChange(eq.id, targetSourceId);
            }}
          >
            <option value="" ?selected=${!eq.targetSourceId}>None (Show Filter Curve Only)</option>
            ${candidateTargets.map(
              (s) =>
                html`<option value=${s.id} ?selected=${s.id === eq.targetSourceId}>
                  ${s.name}
                </option>`,
            )}
          </select>
        </div>

        <div class="wsm-eq-flatten-row">
          <button
            type="button"
            class="sbus-btn sbus-btn-xs sbus-btn-accent wsm-eq-flatten-btn"
            data-testid="btn-auto-flatten-eq"
            title="Synthesize subtractive parametric EQ bands to flatten broad room resonances toward 0 dB (replaces existing bands)"
            @click=${() => handlers.onAutoFlatten(eq.id)}
          >
            Auto-Match Room (Flatten Resonances)
          </button>
        </div>

        ${
          dsp.muted
            ? html`
                <div class="sim-banner wsm-eq-muted-banner" role="status">
                  Virtual EQ output is muted — Magnitude &amp; Phase traces and EQ handles are
                  hidden to compare the raw target trace.
                </div>
              `
            : nothing
        }
        <sbus-dsp-chain-editor
          .entityId=${eq.id}
          .dsp=${dsp}
          max-eq-bands="12"
          allow-negative-delay
          mute-label="Mute Output (Compare Raw Target)"
          tip-text="Tip: Drag EQ handles for Freq/Gain; Shift + Drag or Wheel for Q."
          .canAddEqBand=${Boolean(handlers.onUpdateEqDsp)}
          .canRemoveEqBand=${Boolean(handlers.onUpdateEqDsp && dsp.eqBands.length > 1)}
          .testIds=${WSM_EQ_DSP_TEST_IDS}
          @dsp-patch=${(e: CustomEvent<DspPatchEventDetail>) =>
            handlers.onUpdateEqDsp?.(eq.id, e.detail.patch, e.detail.transactionKey)}
          @eq-band-patch=${(e: CustomEvent<EqBandPatchEventDetail>) => {
            const { bandIndex, patch, transactionKey } = e.detail;
            if (handlers.onUpdateEqDsp) {
              handlers.onUpdateEqDsp(
                eq.id,
                {
                  eqBands: dsp.eqBands.map((b, i) => (i === bandIndex ? { ...b, ...patch } : b)),
                },
                transactionKey,
              );
            } else {
              handlers.onUpdateEqBand(eq.id, bandIndex, {
                enabled: patch.enabled,
                type: patch.type,
                frequency: patch.frequencyHz,
                gainDb: patch.gainDb,
                q: patch.q,
              });
            }
          }}
          @eq-band-add=${() => {
            if (!handlers.onUpdateEqDsp || dsp.eqBands.length >= 12) return;
            const nextBand: ParametricEqBand = {
              id: `band-${Date.now().toString(36)}-${dsp.eqBands.length + 1}`,
              enabled: true,
              type: 'peaking',
              frequencyHz: 1000,
              gainDb: 0,
              q: 2.0,
            };
            this.pendingScrollToLastBand = true;
            handlers.onUpdateEqDsp(eq.id, {
              eqBands: [...dsp.eqBands, nextBand],
            });
            handlers.onAfterAddBand?.();
          }}
          @eq-band-remove=${(e: CustomEvent<EqBandRemoveEventDetail>) => {
            if (!handlers.onUpdateEqDsp || dsp.eqBands.length <= 1) return;
            handlers.onUpdateEqDsp(eq.id, {
              eqBands: dsp.eqBands.filter((b) => b.id !== e.detail.bandId),
            });
          }}
        ></sbus-dsp-chain-editor>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-eq-inspector': WsmEqInspector;
  }
}
