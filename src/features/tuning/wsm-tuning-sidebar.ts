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
import type { DetectedFeedbackTrack } from '../../domain/feedback/types.js';
import type { MeasurementPipelineConfig } from '../../domain/measurement/measurement-config.js';
import { type LiveMeasurementSlotConfig, isLiveSourceId } from '../../domain/sources/live-slot.js';
import { exportSourceDataToFrd, type SourceData } from '../../domain/sources/source-data.js';
import type { UnionSourceConfig } from '../../domain/sources/union-source.js';
import {
  type CalibrationTarget,
  type MixerWatchTarget,
  type SlotSessionTarget,
  type SourceChangeKind,
  type TuningSidebarSourcesTarget,
  type WorkspaceLayoutTarget,
  buildLiveSlotsSnapshotKey,
} from '../../shared-ui/controller-contracts.js';

/** Narrow audio contract required by `<wsm-tuning-sidebar>`. */
export type TuningSidebarAudioTarget = SlotSessionTarget & CalibrationTarget;
import '../../shared-ui/wsm-ring-log-card.js';
import type { EqInspectorHandlers } from './inspectors/eq/wsm-eq-inspector.js';
import './inspectors/live/wsm-live-inspector.js';
import './inspectors/stored/wsm-stored-inspector.js';
import './inspectors/union/wsm-union-inspector.js';
import { wsmTuningSidebarCss } from './wsm-tuning-sidebar.css.js';

type WsmTuningLazyKey = 'wsm-eq-inspector' | 'wsm-advanced-settings';

@customElement('wsm-tuning-sidebar')
/**
 * Tuning mode sidebar web component managing source selection and active property inspection.
 *
 * @fires prefetch-mixer-watch - Bubbled from `<wsm-live-inspector>` on Mixer Watch hover.
 */
export class WsmTuningSidebar extends LitElement {
  static styles = wsmTuningSidebarCss;

  @property({ attribute: false })
  public audio: TuningSidebarAudioTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: TuningSidebarSourcesTarget | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchTarget | null = null;

  @property({ attribute: false })
  public onReload?: () => void;

  private hasCompletedFirstUpdate = false;
  private eqPrefetchScheduled = false;

  private readonly lazy = new LazyElementController<WsmTuningLazyKey>(this, {
    loaders: {
      'wsm-eq-inspector': () => import('./inspectors/eq/wsm-eq-inspector.js'),
      'wsm-advanced-settings': () => import('./inspectors/calibration/wsm-advanced-settings.js'),
    },
    tags: {
      'wsm-eq-inspector': 'wsm-eq-inspector',
      'wsm-advanced-settings': 'wsm-advanced-settings',
    },
  });

  @state()
  private frdImportError: string | null = null;

  @state()
  private frdExportNotice: string | null = null;

  private frdExportTimer: number | null = null;

  private readonly audioSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.audio
        ? {
            availableChannels: this.audio.availableChannels,
            globalReferenceChannel: this.audio.globalReferenceChannel,
            isHardwareDisconnected: this.audio.isHardwareDisconnected,
            slotsKey: buildLiveSlotsSnapshotKey(this.audio.getLiveSlots()),
            calibrations: this.audio.getSavedCalibrations(),
          }
        : null,
  });
  private readonly workspaceSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.workspace
        ? {
            splWeighting: this.workspace.splWeighting,
            audioInputMode: this.workspace.audioInputMode,
            tuningAdvancedOpen: this.workspace.tuningAdvancedOpen,
          }
        : null,
  });
  private readonly mixerSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.mixerWatch
        ? {
            enabled: this.mixerWatch.config.enabled,
            enabledChannelCount: this.mixerWatch.enabledChannelCount,
          }
        : null,
  });
  private readonly sourcesSub = new StoreSubscriptionController<unknown, [SourceChangeKind]>(
    this,
    null,
    {
      // Skip 25 Hz 'live' frame re-renders when inspecting a static Stored/EQ/Union source
      // and Mixer Watch ring log is inactive!
      shouldProcess: (kind) => {
        if (kind !== 'live') return true;
        const sel = this.sources?.selection.selectedId ?? 'live-measurement';
        return (
          isLiveSourceId(sel) ||
          Boolean(this.mixerWatch?.config.enabled) ||
          (this.sources?.live.getFeedbackRingLog().length ?? 0) > 0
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

  protected firstUpdated(): void {
    this.hasCompletedFirstUpdate = true;
    if (typeof window === 'undefined' || !this.isConnected) return;
    if ((this.sources?.authored.eq.length ?? 0) > 0) {
      this.eqPrefetchScheduled = true;
      this.lazy.prefetchIdle('wsm-eq-inspector', undefined, 2000);
    }
  }

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.mixerSub.setSource(this.mixerWatch);
    this.sourcesSub.setSource(this.sources);

    const selectedId = this.sources?.selection.selectedId;
    if (selectedId && this.sources?.authored.eq.some((e) => e.id === selectedId)) {
      void this.lazy.ensure('wsm-eq-inspector');
    } else if (
      this.hasCompletedFirstUpdate &&
      !this.eqPrefetchScheduled &&
      (this.sources?.authored.eq.length ?? 0) > 0
    ) {
      this.eqPrefetchScheduled = true;
      this.lazy.prefetchIdle('wsm-eq-inspector', undefined, 2000);
    }
    if (this.workspace?.tuningAdvancedOpen) {
      void this.lazy.ensure('wsm-advanced-settings');
    }
  }

  private renderActiveInspector(
    allSources: readonly SourceData[],
  ): TemplateResult | typeof nothing {
    const audio = this.audio!;
    const workspace = this.workspace!;
    const sources = this.sources!;
    const mixerWatch = this.mixerWatch!;
    const selectedId = sources.selection.selectedId;
    const activeLiveId = sources.selection.activeLiveId;
    const liveSlot = audio.getLiveSlot(activeLiveId);
    const activeLiveSource = sources.live.get(activeLiveId);
    const canDeleteSlot = audio.getLiveSlots().length > 1;

    if (!isLiveSourceId(selectedId)) {
      const stored = sources.authored.stored.find((s) => s.id === selectedId);
      if (stored) {
        return html`
          <wsm-stored-inspector
            .stored=${stored}
            @export-stored-frd=${(e: CustomEvent<{ stored: SourceData }>) =>
              this.exportSourceFrd(e.detail.stored)}
            @delete-stored=${(e: CustomEvent<{ id: string }>) => {
              sources.authored.deleteStored(e.detail.id);
              audio.persistState('replace');
            }}
            @update-stored=${(
              e: CustomEvent<{
                id: string;
                partial: Partial<
                  Pick<SourceData, 'name' | 'gainOffsetDb' | 'delayOffsetMs' | 'invertPolarity'>
                >;
              }>,
            ) => sources.authored.updateStored(e.detail.id, e.detail.partial)}
          ></wsm-stored-inspector>
        `;
      }

      const eq = sources.authored.eq.find((s) => s.id === selectedId);
      if (eq) {
        if (this.lazy.hasError('wsm-eq-inspector')) {
          return this.lazy.renderFallback('wsm-eq-inspector', {
            testId: 'eq-inspector-load-fallback',
            onReload: this.onReload,
          });
        }
        const eqHandlers: EqInspectorHandlers = {
          onRename: (eqId, name) => sources.authored.renameEq(eqId, name),
          onExportFrd: (eqId) => this.exportSourceFrd(allSources.find((s) => s.id === eqId)),
          onAutoFlatten: (eqId) => sources.autoFlattenRoomModesWithEq(eqId),
          onTargetSourceChange: (eqId, targetSourceId) =>
            sources.authored.setEqTarget(eqId, targetSourceId),
          onUpdateEqBand: (eqId, bandIdx, partial) =>
            sources.authored.updateEqBand(eqId, bandIdx, partial),
          onUpdateEqDsp: (eqId, patch, txKey) => sources.authored.updateEqDsp(eqId, patch, txKey),
          onDelete: (eqId) => {
            sources.authored.deleteEq(eqId);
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

      const union = sources.authored.union.find((s) => s.id === selectedId);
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
            ) => sources.authored.updateUnion(e.detail.unionId, e.detail.partial)}
            @export-union-frd=${(e: CustomEvent<{ unionId: string }>) =>
              this.exportSourceFrd(allSources.find((s) => s.id === e.detail.unionId))}
            @delete-union=${(e: CustomEvent<{ unionId: string }>) => {
              sources.authored.deleteUnion(e.detail.unionId);
              audio.persistState('replace');
            }}
          ></wsm-union-inspector>
        `;
      }
    }

    if (!liveSlot) return nothing;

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
        .savedCalibrations=${audio.getSavedCalibrations()}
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
              onReload: this.onReload,
            })
          : nothing
      }
    `;
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources || !this.mixerWatch) {
      return nothing;
    }

    const audio = this.audio;
    const sources = this.sources;
    const mixerWatch = this.mixerWatch;
    const allSources = sources.getAllSources();
    const selectedSourceId = sources.selection.selectedId;
    const feedbackRingLog = sources.live.getFeedbackRingLog();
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
              sources.selection.select(e.detail.id);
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
                  sources.authored.addEq();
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
                  sources.authored.addUnion();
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
                        sources.authored.importFrd(text, file.name);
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
                    sources.authored.applyFeedbackNotch(e.detail.track);
                    audio.persistState('none');
                  }}
                  @clear-ring-log=${() => sources.live.clearFeedbackRingLog()}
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
