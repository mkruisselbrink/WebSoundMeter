// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector template for Math / Union derived trace sources.
 */

import type { TemplateResult } from 'lit';
import { html, nothing } from 'lit';
import type { SourceData } from '../../../domain/sources/source-data.js';
import type { UnionOperation, UnionSourceConfig } from '../../../domain/sources/union-source.js';
import { UNION_OPERATION_LABELS } from '../../../domain/sources/union-source.js';

/** Callback handlers for Math / Union inspector actions. */
export interface UnionInspectorHandlers {
  readonly onUpdateUnion: (
    unionId: string,
    partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>,
  ) => void;
  readonly onExportFrd?: (unionId: string) => void;
  readonly onDelete?: (unionId: string) => void;
}

const ORDERED_BINARY_OPS: ReadonlySet<UnionOperation> = new Set(['diff-db', 'subtract', 'apply']);

/** Renders the property inspector for a Math / Union source. */
export function renderUnionInspector(
  union: UnionSourceConfig,
  allSources: readonly SourceData[],
  handlers: UnionInspectorHandlers,
): TemplateResult {
  const candidates = allSources.filter((s) => s.id !== union.id);
  const isBinaryOp = ORDERED_BINARY_OPS.has(union.operation);
  const selectedIds = new Set(union.sourceIds);

  return html`
    <div
      class="sbus-form-section"
      data-testid="inspector-union-source"
      data-doc-region="union-inspector"
    >
      <div class="sbus-form-section-title">
        <span>${union.name}</span>
        <div style="display:flex;gap:4px;flex-shrink:0;">
          ${
            handlers.onExportFrd
              ? html`
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-export-union-frd"
                    title="Export Math / Union Magnitude + Phase trace as .frd file"
                    @click=${() => handlers.onExportFrd?.(union.id)}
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
                    @click=${() => handlers.onDelete?.(union.id)}
                  >
                    Delete
                  </button>
                `
              : nothing
          }
        </div>
      </div>

      <div class="sbus-xy-grid">
        <div class="sbus-mini-field full-width">
          <label for="wsm-union-name">Trace Name</label>
          <input
            type="text"
            id="wsm-union-name"
            name="union-trace-name"
            aria-label="Math Trace Name"
            data-testid="input-union-name"
            .value=${union.name}
            @input=${(e: Event) =>
              handlers.onUpdateUnion(union.id, {
                name: (e.target as HTMLInputElement).value,
              })}
          />
        </div>

        <div class="sbus-mini-field full-width">
          <label for="wsm-union-operation">Math Operation</label>
          <select
            id="wsm-union-operation"
            name="union-math-operation"
            aria-label="Union Math Operation"
            .value=${union.operation}
            @change=${(e: Event) => {
              const nextOp = (e.target as HTMLSelectElement).value as UnionOperation;
              if (ORDERED_BINARY_OPS.has(nextOp) && union.sourceIds.length !== 2) {
                const s0 = union.sourceIds[0] ?? candidates[0]?.id ?? '';
                const s1 = union.sourceIds[1] ?? candidates.find((c) => c.id !== s0)?.id ?? s0;
                handlers.onUpdateUnion(union.id, {
                  operation: nextOp,
                  sourceIds: [s0, s1],
                });
              } else {
                handlers.onUpdateUnion(union.id, { operation: nextOp });
              }
            }}
          >
            ${Object.entries(UNION_OPERATION_LABELS).map(
              ([k, label]) =>
                html`<option value=${k} ?selected=${k === union.operation}>${label}</option>`,
            )}
          </select>
        </div>

        ${
          isBinaryOp
            ? html`
                <div class="sbus-mini-field full-width">
                  <label for="wsm-union-source-a">Source A</label>
                  <select
                    id="wsm-union-source-a"
                    name="union-source-a"
                    aria-label="Union Source A"
                    .value=${union.sourceIds[0] ?? ''}
                    @change=${(e: Event) => {
                      const srcA = (e.target as HTMLSelectElement).value;
                      handlers.onUpdateUnion(union.id, {
                        sourceIds: [srcA, union.sourceIds[1] ?? srcA],
                      });
                    }}
                  >
                    ${candidates.map(
                      (s) =>
                        html`<option value=${s.id} ?selected=${s.id === union.sourceIds[0]}>
                          ${s.name}
                        </option>`,
                    )}
                  </select>
                </div>

                <div class="sbus-mini-field full-width">
                  <label for="wsm-union-source-b">Source B</label>
                  <select
                    id="wsm-union-source-b"
                    name="union-source-b"
                    aria-label="Union Source B"
                    .value=${union.sourceIds[1] ?? ''}
                    @change=${(e: Event) => {
                      const srcB = (e.target as HTMLSelectElement).value;
                      handlers.onUpdateUnion(union.id, {
                        sourceIds: [union.sourceIds[0] ?? srcB, srcB],
                      });
                    }}
                  >
                    ${candidates.map(
                      (s) =>
                        html`<option value=${s.id} ?selected=${s.id === union.sourceIds[1]}>
                          ${s.name}
                        </option>`,
                    )}
                  </select>
                </div>
              `
            : html`
                <div
                  class="sbus-mini-field full-width"
                  role="group"
                  aria-label="Sources to Combine"
                >
                  <span>Sources to Combine (${union.sourceIds.length} selected)</span>
                  <div class="union-source-checklist" data-testid="union-source-checklist">
                    ${candidates.map((s) => {
                      const checked = selectedIds.has(s.id);
                      return html`
                        <label class="union-check-row">
                          <input
                            type="checkbox"
                            name="union-include-${s.id}"
                            aria-label="Include ${s.name} in Union"
                            .checked=${checked}
                            @change=${(e: Event) => {
                              const nextChecked = (e.target as HTMLInputElement).checked;
                              const nextSet = new Set(union.sourceIds);
                              if (nextChecked) {
                                nextSet.add(s.id);
                              } else if (nextSet.size > 1) {
                                nextSet.delete(s.id);
                              } else {
                                (e.target as HTMLInputElement).checked = true;
                                return;
                              }
                              const ordered = candidates
                                .map((c) => c.id)
                                .filter((id) => nextSet.has(id));
                              handlers.onUpdateUnion(union.id, {
                                sourceIds: ordered.length > 0 ? ordered : [s.id],
                              });
                            }}
                          />
                          <span class="sbus-swatch" style="background:${s.color}"></span>
                          <span class="source-name">${s.name}</span>
                        </label>
                      `;
                    })}
                  </div>
                </div>
              `
        }
      </div>
    </div>
  `;
}
