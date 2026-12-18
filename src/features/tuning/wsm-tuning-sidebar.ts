// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-tuning-sidebar>` encapsulating the Tuning mode source tree,
 * active source inspector dispatch, and optional Feedback Ring Log card.
 */

import 'stagebus/define/sbus-entity-tree';
import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { LazyElementController } from 'stagebus/ui/lazy-load';
import type {
  EntitySelectEventDetail,
  EntityToggleEventDetail,
  EntityTreeItem,
} from 'stagebus/ui/entity-tree';
import { downloadTextFile, slugifyFilename } from 'stagebus/utils';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { exportSourceDataToFrd, type SourceData } from '../../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../../domain/sources/union-source.js';
import type { MeasurementPipelineConfig } from '../../dsp/analyzer-pipeline.js';
import type { LiveMeasurementSlotConfig } from '../../dsp/dsp-worker-protocol.js';
import type { DetectedFeedbackTrack } from '../../dsp/feedback-detector.js';
import type {
  AudioSessionTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import '../../shared-ui/wsm-ring-log-card.js';
import {
  isLiveSourceId,
  type SourceChangeKind,
  type SourceStore,
} from '../../state/source-store.js';
import type { EqInspectorHandlers } from './inspectors/eq/wsm-eq-inspector.js';
import './inspectors/live/wsm-live-inspector.js';
import './inspectors/stored/wsm-stored-inspector.js';
import './inspectors/union/wsm-union-inspector.js';
import { wsmTuningSidebarCss } from './wsm-tuning-sidebar.css.js';

type WsmTuningLazyKey = 'wsm-eq-inspector' | 'wsm-advanced-settings';

const DEFAULT_TUNING_LAZY_LOADERS: Record<WsmTuningLazyKey, () => Promise<unknown>> = {
  'wsm-eq-inspector': () => import('./inspectors/eq/wsm-eq-inspector.js'),
  'wsm-advanced-settings': () => import('./inspectors/calibration/wsm-advanced-settings.js'),
};

@customElement('wsm-tuning-sidebar')
/**
 * Tuning mode sidebar web component managing source selection and active property inspection.
 *
 * @fires prefetch-mixer-watch - Bubbled from `<wsm-live-inspector>` on Mixer Watch hover.
 */
export class WsmTuningSidebar extends LitElement {
  static styles = wsmTuningSidebarCss;

  @property({ attribute: false })
  public audio: AudioSessionTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: SourceStore | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchTarget | null = null;

  @property({ attribute: false })
  public lazyLoaders?: Partial<Record<WsmTuningLazyKey, () => Promise<unknown>>>;

  private readonly lazy = new LazyElementController<WsmTuningLazyKey>(this, {
    loaders: {
      'wsm-eq-inspector': () =>
        (
          this.lazyLoaders?.['wsm-eq-inspector'] ?? DEFAULT_TUNING_LAZY_LOADERS['wsm-eq-inspector']
        )(),
      'wsm-advanced-settings': () =>
        (
          this.lazyLoaders?.['wsm-advanced-settings'] ??
          DEFAULT_TUNING_LAZY_LOADERS['wsm-advanced-settings']
        )(),
    },
  });

  @state()
  private frdImportError: string | null = null;

  @state()
  private frdExportNotice: string | null = null;

  private frdExportTimer: number | null = null;

  private readonly audioSub = new StoreSubscriptionController(this, null);
  private readonly workspaceSub = new StoreSubscriptionController(this, null);
  private readonly mixerSub = new StoreSubscriptionController(this, null);
  private readonly sourcesSub = new StoreSubscriptionController<unknown, [SourceChangeKind]>(
    this,
    null,
    {
      // Skip 25 Hz 'live' frame re-renders when inspecting a static Stored/EQ/Union source
      // and Mixer Watch ring log is inactive!
      shouldProcess: (kind) => {
        if (kind !== 'live') return true;
        const sel = this.sources?.getSelectedSourceId() ?? 'live-measurement';
        return (
          isLiveSourceId(sel) ||
          Boolean(this.mixerWatch?.config.enabled) ||
          (this.sources?.getFeedbackRingLog().length ?? 0) > 0
        );
      },
    },
  );

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.frdExportTimer !== null) {
      window.clearTimeout(this.frdExportTimer);
      this.frdExportTimer = null;
    }
  }

  private showFrdExportNotice(filename: string): void {
    this.frdExportNotice = `Exported ${filename}`;
    if (this.frdExportTimer !== null) {
      window.clearTimeout(this.frdExportTimer);
    }
    this.frdExportTimer = window.setTimeout(() => {
      this.frdExportNotice = null;
      this.frdExportTimer = null;
    }, 3500);
  }

  private exportSourceFrd(src: SourceData | undefined): void {
    if (!src) return;
    const frdText = exportSourceDataToFrd(src);
    const filename = `${slugifyFilename(src.name, 'trace')}.frd`;
    downloadTextFile(frdText, filename, 'text/plain;charset=utf-8');
    this.showFrdExportNotice(filename);
  }

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.mixerSub.setSource(this.mixerWatch);
    this.sourcesSub.setSource(this.sources);

    const selectedId = this.sources?.getSelectedSourceId();
    if (selectedId && this.sources?.getEqSources().some((e) => e.id === selectedId)) {
      void this.lazy.ensure('wsm-eq-inspector');
    }
    if (this.workspace?.tuningAdvancedOpen) {
      void this.lazy.ensure('wsm-advanced-settings');
    }
  }

  private renderActiveInspector(allSources: readonly SourceData[]): TemplateResult {
    const audio = this.audio!;
    const workspace = this.workspace!;
    const sources = this.sources!;
    const mixerWatch = this.mixerWatch!;
    const selectedId = sources.getSelectedSourceId();
    const activeLiveId = sources.getActiveLiveSourceId();
    const liveSlot = audio.engine!.getLiveSlot(activeLiveId);
    const activeLiveSource = sources.getLiveSource(activeLiveId);
    const canDeleteSlot = (audio.engine?.getLiveSlots().length ?? 1) > 1;

    if (!isLiveSourceId(selectedId)) {
      const stored = sources.getStoredSources().find((s) => s.id === selectedId);
      if (stored) {
        return html`
          <wsm-stored-inspector
            .stored=${stored}
            @export-stored-frd=${(e: CustomEvent<{ stored: SourceData }>) =>
              this.exportSourceFrd(e.detail.stored)}
            @delete-stored=${(e: CustomEvent<{ id: string }>) => {
              sources.deleteStoredSource(e.detail.id);
              audio.persistState('replace');
            }}
            @update-stored=${(
              e: CustomEvent<{
                id: string;
                partial: Partial<
                  Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs' | 'invertPolarity'>
                >;
              }>,
            ) => sources.updateStoredSource(e.detail.id, e.detail.partial)}
          ></wsm-stored-inspector>
        `;
      }

      const eq = sources.getEqSources().find((s) => s.id === selectedId);
      if (eq) {
        if (this.lazy.hasError('wsm-eq-inspector')) {
          return this.lazy.renderFallback('wsm-eq-inspector', {
            testId: 'eq-inspector-load-fallback',
          });
        }
        const eqHandlers: EqInspectorHandlers = {
          onRename: (eqId, name) => sources.renameEqSource(eqId, name),
          onExportFrd: (eqId) => this.exportSourceFrd(allSources.find((s) => s.id === eqId)),
          onAutoFlatten: (eqId) => sources.autoFlattenRoomModesWithEq(eqId),
          onTargetSourceChange: (eqId, targetSourceId) =>
            sources.setEqTargetSource(eqId, targetSourceId),
          onUpdateEqBand: (eqId, bandIdx, partial) => sources.updateEqBand(eqId, bandIdx, partial),
          onUpdateEqDsp: (eqId, patch, txKey) => sources.updateEqDsp(eqId, patch, txKey),
          onDelete: (eqId) => {
            sources.deleteEqSource(eqId);
            audio.persistState('replace');
          },
        };
        return html`
          <wsm-eq-inspector
            .eq=${eq}
            .allSources=${allSources}
            .handlers=${eqHandlers}
          ></wsm-eq-inspector>
        `;
      }

      const union = sources.getUnionSources().find((s) => s.id === selectedId);
      if (union) {
        return html`
          <wsm-union-inspector
            .union=${union}
            .allSources=${allSources}
            @update-union=${(
              e: CustomEvent<{
                unionId: string;
                partial: Partial<Pick<UnionSourceConfig, 'name' | 'operation' | 'sourceIds'>>;
              }>,
            ) => sources.updateUnionSource(e.detail.unionId, e.detail.partial)}
            @export-union-frd=${(e: CustomEvent<{ unionId: string }>) =>
              this.exportSourceFrd(allSources.find((s) => s.id === e.detail.unionId))}
            @delete-union=${(e: CustomEvent<{ unionId: string }>) => {
              sources.deleteUnionSource(e.detail.unionId);
              audio.persistState('replace');
            }}
          ></wsm-union-inspector>
        `;
      }
    }

    const advancedHasError =
      workspace.tuningAdvancedOpen && this.lazy.hasError('wsm-advanced-settings');

    return html`
      <wsm-live-inspector
        .cfg=${liveSlot.config}
        .liveSlot=${liveSlot}
        .delayEstimate=${activeLiveSource?.delayEstimate}
        .levels=${activeLiveSource?.levels}
        .splWeighting=${workspace.splWeighting}
        .audioInputMode=${workspace.audioInputMode}
        .isHardwareDisconnected=${audio.isHardwareDisconnected}
        .availableChannels=${audio.availableChannels}
        .globalReferenceChannel=${audio.globalReferenceChannel}
        .showAdvanced=${workspace.tuningAdvancedOpen && !advancedHasError}
        .canDeleteSlot=${canDeleteSlot}
        .savedCalibrations=${audio.calibrationMgr.getAll()}
        .activeCalibrationId=${liveSlot.activeCalibrationId ?? ''}
        .mixerWatchEnabled=${mixerWatch.config.enabled}
        .mixerWatchChannelCount=${mixerWatch.enabledChannelCount}
        @capture-trace=${() => {
          sources.captureCurrentTrace();
          audio.persistState('replace');
        }}
        @reset-averaging=${() => audio.resetAveraging(liveSlot.id, true)}
        @delete-live-slot=${() => audio.removeLiveSlot(liveSlot.id)}
        @update-slot-meta=${(
          e: CustomEvent<{
            partial: Partial<
              Pick<
                LiveMeasurementSlotConfig,
                'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel'
              >
            >;
          }>,
        ) => audio.updateLiveSlotMeta(liveSlot.id, e.detail.partial)}
        @find-and-apply-delay=${() => audio.findAndApplyDelay(liveSlot.id)}
        @update-measurement-config=${(
          e: CustomEvent<{ partial: Partial<MeasurementPipelineConfig> }>,
        ) => audio.updateMeasurementConfig(e.detail.partial, liveSlot.id)}
        @open-mixer-watch=${() => mixerWatch.openModal()}
        @select-calibration=${(e: CustomEvent<{ calibrationId: string | null }>) =>
          audio.selectCalibration(liveSlot.id, e.detail.calibrationId)}
        @delete-calibration=${(e: CustomEvent<{ calibrationId: string }>) =>
          audio.deleteCalibration(liveSlot.id, e.detail.calibrationId)}
        @upload-calibration=${(e: CustomEvent<{ file: File }>) =>
          audio.uploadCalibrationFile(liveSlot.id, e.detail.file)}
        @toggle-advanced=${() => workspace.setTuningAdvancedOpen(!workspace.tuningAdvancedOpen)}
      ></wsm-live-inspector>
      ${
        advancedHasError
          ? this.lazy.renderFallback('wsm-advanced-settings', {
              testId: 'advanced-settings-load-fallback',
            })
          : nothing
      }
    `;
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources || !this.mixerWatch || !this.audio.engine) {
      return nothing;
    }

    const audio = this.audio;
    const sources = this.sources;
    const mixerWatch = this.mixerWatch;
    const allSources = sources.getAllSources();
    const selectedSourceId = sources.getSelectedSourceId();
    const feedbackRingLog = sources.getFeedbackRingLog();
    const treeItems: EntityTreeItem[] = allSources.map((src) => ({
      id: src.id,
      title: src.name,
      selected: selectedSourceId === src.id,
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
            section-title="Sources (${allSources.length})"
            list-test-id="source-list"
            .items=${treeItems}
            @entity-select=${(e: CustomEvent<EntitySelectEventDetail>) => {
              sources.setSelectedSourceId(e.detail.id);
              audio.persistState('replace');
            }}
            @entity-toggle=${(e: CustomEvent<EntityToggleEventDetail>) =>
              audio.toggleSourceVisibility(e.detail.id, e.detail.active)}
          >
            <div slot="header-actions" class="wsm-tree-actions">
              <button
                type="button"
                class="sbus-btn sbus-btn-xs"
                data-testid="btn-add-meas"
                title="Add Simultaneous Live Measurement Source (M)"
                @click=${audio.addLiveSlot}
              >
                + Meas
              </button>
              <button
                type="button"
                class="sbus-btn sbus-btn-xs"
                data-testid="btn-add-eq"
                title="Add Virtual Parametric EQ & Crossover Source"
                @click=${() => {
                  sources.addVirtualEqSource();
                  audio.persistState('replace');
                }}
              >
                + EQ
              </button>
              <button
                type="button"
                class="sbus-btn sbus-btn-xs"
                data-testid="btn-add-union"
                title="Add Math / Union Source"
                @click=${() => {
                  sources.addUnionSource();
                  audio.persistState('replace');
                }}
              >
                + Math
              </button>
              <input
                type="file"
                id="wsm-input-import-frd"
                name="import-frd-file"
                aria-label="Import .FRD Trace File"
                accept=".frd,.cal,.txt,.csv"
                data-testid="input-import-frd"
                tabindex="-1"
                aria-hidden="true"
                class="wsm-frd-file-input"
                @change=${(e: Event) => {
                  const input = e.target as HTMLInputElement;
                  const file = input.files?.[0];
                  if (file) {
                    void file.text().then((text) => {
                      try {
                        sources.importFrdStoredSource(text, file.name);
                        this.frdImportError = null;
                        audio.persistState('replace');
                      } catch (err) {
                        const detail =
                          err instanceof Error ? err.message : 'Invalid frequency-response format';
                        this.frdImportError = `Could not import "${file.name}": ${detail}`;
                      }
                    });
                  }
                  input.value = '';
                }}
              />
              <button
                type="button"
                class="sbus-btn sbus-btn-xs"
                data-testid="btn-import-frd"
                title="Import Predicted or Measured .FRD Curve as Stored Trace"
                @click=${() => {
                  const input = this.renderRoot.querySelector(
                    '#wsm-input-import-frd',
                  ) as HTMLInputElement | null;
                  input?.click();
                }}
              >
                + .FRD
              </button>
            </div>
          </sbus-entity-tree>
          ${
            this.frdImportError
              ? html`
                  <div class="wsm-inline-error" role="alert" data-testid="frd-import-error">
                    <span>${this.frdImportError}</span>
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-xs"
                      aria-label="Dismiss import error"
                      @click=${() => {
                        this.frdImportError = null;
                      }}
                    >
                      ×
                    </button>
                  </div>
                `
              : nothing
          }
        </div>

        ${
          this.frdExportNotice
            ? html`
                <div
                  class="notch-confirm-banner"
                  role="status"
                  aria-live="polite"
                  data-testid="frd-export-toast"
                >
                  <span>${this.frdExportNotice}</span>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    aria-label="Dismiss export notice"
                    @click=${() => {
                      this.frdExportNotice = null;
                      if (this.frdExportTimer !== null) {
                        window.clearTimeout(this.frdExportTimer);
                        this.frdExportTimer = null;
                      }
                    }}
                  >
                    ×
                  </button>
                </div>
              `
            : nothing
        }
        ${this.renderActiveInspector(allSources)}
        ${
          mixerWatch.config.enabled || feedbackRingLog.length > 0
            ? html`
                <wsm-ring-log-card
                  .feedbackRingLog=${feedbackRingLog}
                  .canViewEqInTuning=${false}
                  @apply-feedback-notch=${(e: CustomEvent<{ track: DetectedFeedbackTrack }>) => {
                    sources.applyFeedbackNotchToEq(e.detail.track);
                    audio.persistState('none');
                  }}
                  @clear-ring-log=${() => sources.clearFeedbackRingLog()}
                ></wsm-ring-log-card>
              `
            : nothing
        }
      </aside>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-tuning-sidebar': WsmTuningSidebar;
  }
}
