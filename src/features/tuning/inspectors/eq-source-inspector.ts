// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector template for Virtual Parametric EQ & Crossover sources.
 */

import 'stagebus/define/sbus-dsp-chain-editor';
import type {
  DspPatchEventDetail,
  EqBandPatchEventDetail,
  EqBandRemoveEventDetail,
} from 'stagebus/audio-ui/dsp-chain-editor';
import type { BiquadSpec, ParametricEqBand } from 'stagebus/dsp';
import { html, nothing, type TemplateResult } from 'lit';
import {
  type EqualizerSourceConfig,
  type SourceDspPatch,
  resolveEqDspConfig,
} from '../../../domain/sources/eq-source.js';
import type { SourceData } from '../../../domain/sources/source-data.js';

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

/** Renders the property inspector for a Virtual Parametric EQ source. */
export function renderEqInspector(
  eq: EqualizerSourceConfig,
  allSources: readonly SourceData[],
  handlers: EqInspectorHandlers,
): TemplateResult {
  const candidateTargets = allSources.filter(
    (s) => s.kind === 'measurement' || s.kind === 'stored',
  );
  const dsp = resolveEqDspConfig(eq);

  return html`
    <div class="sbus-form-section" data-testid="inspector-eq-source" data-doc-region="eq-inspector">
      <div class="sbus-form-section-title">
        <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${eq.name}</span>
          ${
            dsp.muted
              ? html`<span class="wsm-eq-muted-badge" data-testid="eq-muted-badge">MUTED</span>`
              : nothing
          }
        </span>
        <div style="display:flex;gap:4px;flex-shrink:0;">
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
              <div class="sbus-field-row" style="margin-bottom:6px;">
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

      <div class="sbus-field-row" style="margin-bottom:6px;">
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

      <div style="margin-bottom:8px;">
        <button
          type="button"
          class="sbus-btn sbus-btn-xs sbus-btn-accent"
          style="width:100%;justify-content:center;"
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
              <div class="sim-banner" style="margin-bottom:8px;" role="status">
                Virtual EQ output is muted — Magnitude &amp; Phase traces and EQ handles are hidden
                to compare the raw target trace.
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
