// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Tuning mode sidebar template combining the source tree, active inspector, and ring log.
 */

import type {
  EntitySelectEventDetail,
  EntityToggleEventDetail,
  EntityTreeItem,
} from 'stagebus/ui/entity-tree';
import { html, nothing, type TemplateResult } from 'lit';
import type { SourceData } from '../../domain/sources/source-data.js';
import type { DetectedFeedbackTrack } from '../../dsp/feedback-detector.js';
import '../../shared-ui/wsm-ring-log-card.js';

/** Props and callbacks for rendering the Tuning mode sidebar. */
export interface SidebarViewProps {
  readonly allSources: readonly SourceData[];
  readonly selectedSourceId: string;
  readonly inspectorContent: TemplateResult;
  readonly feedbackRingLog?: readonly DetectedFeedbackTrack[];
  readonly showTuningRingLog?: boolean;
  readonly frdImportError?: string | null;
  readonly onDismissFrdImportError?: () => void;
  readonly frdExportNotice?: string | null;
  readonly onDismissFrdExportNotice?: () => void;
  readonly onApplyFeedbackNotch?: (track: DetectedFeedbackTrack) => void;
  readonly onClearFeedbackRingLog?: () => void;
  readonly onAddLiveSource?: () => void;
  readonly onAddEqSource: () => void;
  readonly onAddUnionSource: () => void;
  readonly onImportFrdFile?: (file: File) => void;
  readonly onSelectSource: (id: string) => void;
  readonly onToggleSourceVisibility: (id: string, visible: boolean) => void;
}

/** Renders the Tuning mode sidebar containing Sources list, active inspector, and optional ring log. */
export function renderSidebar(props: SidebarViewProps): TemplateResult {
  const treeItems: EntityTreeItem[] = props.allSources.map((src) => ({
    id: src.id,
    title: src.name,
    selected: props.selectedSourceId === src.id,
    color: src.color,
    badge: src.kind === 'union' ? 'math' : src.kind,
    testId: `source-item-${src.id}`,
    toggle: {
      kind: 'checkbox',
      active: src.visible,
      ariaLabel: `Toggle visibility for ${src.name}`,
    },
  }));

  return html`
    <aside class="sidebar" data-doc-region="tuning-sidebar">
      <div class="sbus-form-section" data-doc-region="sources-card">
        <sbus-entity-tree
          section-title="Sources (${props.allSources.length})"
          list-test-id="source-list"
          .items=${treeItems}
          @entity-select=${(e: CustomEvent<EntitySelectEventDetail>) =>
            props.onSelectSource(e.detail.id)}
          @entity-toggle=${(e: CustomEvent<EntityToggleEventDetail>) =>
            props.onToggleSourceVisibility(e.detail.id, e.detail.active)}
        >
          <div slot="header-actions" class="wsm-tree-actions">
            ${
              props.onAddLiveSource
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      data-testid="btn-add-meas"
                      title="Add Simultaneous Live Measurement Source (M)"
                      @click=${props.onAddLiveSource}
                    >
                      + Meas
                    </button>
                  `
                : nothing
            }
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              data-testid="btn-add-eq"
              title="Add Virtual Parametric EQ & Crossover Source"
              @click=${props.onAddEqSource}
            >
              + EQ
            </button>
            <button
              type="button"
              class="sbus-btn sbus-btn-xs"
              data-testid="btn-add-union"
              title="Add Math / Union Source"
              @click=${props.onAddUnionSource}
            >
              + Math
            </button>
            ${
              props.onImportFrdFile
                ? html`
                    <input
                      type="file"
                      id="wsm-input-import-frd"
                      name="import-frd-file"
                      aria-label="Import .FRD Trace File"
                      accept=".frd,.cal,.txt,.csv"
                      data-testid="input-import-frd"
                      tabindex="-1"
                      aria-hidden="true"
                      style="display:none;"
                      @change=${(e: Event) => {
                        const input = e.target as HTMLInputElement;
                        const file = input.files?.[0];
                        if (file) {
                          props.onImportFrdFile?.(file);
                        }
                        input.value = '';
                      }}
                    />
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      data-testid="btn-import-frd"
                      title="Import Predicted or Measured .FRD Curve as Stored Trace"
                      @click=${(e: Event) => {
                        const btn = e.currentTarget as HTMLButtonElement;
                        const input = btn.parentElement?.querySelector(
                          '#wsm-input-import-frd',
                        ) as HTMLInputElement | null;
                        input?.click();
                      }}
                    >
                      + .FRD
                    </button>
                  `
                : nothing
            }
          </div>
        </sbus-entity-tree>
        ${
          props.frdImportError
            ? html`
                <div class="wsm-inline-error" role="alert" data-testid="frd-import-error">
                  <span>${props.frdImportError}</span>
                  ${
                    props.onDismissFrdImportError
                      ? html`<button
                          type="button"
                          class="sbus-btn sbus-btn-xs"
                          aria-label="Dismiss import error"
                          @click=${props.onDismissFrdImportError}
                        >
                          ×
                        </button>`
                      : nothing
                  }
                </div>
              `
            : nothing
        }
      </div>

      ${
        props.frdExportNotice
          ? html`
              <div
                class="notch-confirm-banner"
                role="status"
                aria-live="polite"
                data-testid="frd-export-toast"
              >
                <span>${props.frdExportNotice}</span>
                ${
                  props.onDismissFrdExportNotice
                    ? html`<button
                        type="button"
                        class="sbus-btn sbus-btn-xs"
                        aria-label="Dismiss export notice"
                        @click=${props.onDismissFrdExportNotice}
                      >
                        ×
                      </button>`
                    : nothing
                }
              </div>
            `
          : nothing
      }
      ${props.inspectorContent}
      ${
        (props.showTuningRingLog || (props.feedbackRingLog?.length ?? 0) > 0) &&
        props.onApplyFeedbackNotch &&
        props.onClearFeedbackRingLog
          ? html`
              <wsm-ring-log-card
                .feedbackRingLog=${props.feedbackRingLog ?? []}
                .canViewEqInTuning=${false}
                @apply-feedback-notch=${(e: CustomEvent<{ track: DetectedFeedbackTrack }>) =>
                  props.onApplyFeedbackNotch?.(e.detail.track)}
                @clear-ring-log=${() => props.onClearFeedbackRingLog?.()}
              ></wsm-ring-log-card>
            `
          : nothing
      }
    </aside>
  `;
}
