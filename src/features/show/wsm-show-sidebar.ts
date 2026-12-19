// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-show-sidebar>` encapsulating the desktop/tablet Live Show sidebar.
 */

import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { DetectedFeedbackTrack } from '../../domain/feedback/types.js';
import type { MeasurementPipelineConfig } from '../../domain/measurement/measurement-config.js';
import type { LiveMeasurementSlotConfig } from '../../domain/sources/live-slot.js';
import type { SplAlertThresholds } from '../../domain/spl/spl-history-types.js';
import {
  type MixerWatchTarget,
  type ShowSidebarSourcesTarget,
  type SlotSessionTarget,
  type SourceChangeKind,
  type SplSessionTarget,
  type WorkspaceLayoutTarget,
  buildLiveSlotsSnapshotKey,
} from '../../shared-ui/controller-contracts.js';
import '../../shared-ui/wsm-ring-log-card.js';

/** Narrow audio contract required by `<wsm-show-sidebar>`. */
export type ShowSidebarAudioTarget = SlotSessionTarget & SplSessionTarget;
import './wsm-live-mics-card.js';
import { ShowNotchController } from './show-notch-controller.js';
import './wsm-show-limits-card.js';
import { wsmShowSidebarCss } from './wsm-show-sidebar.css.js';

@customElement('wsm-show-sidebar')
/**
 * Live Show sidebar web component rendering mic watch, feedback ring log, and SPL limits.
 *
 * @fires prefetch-mixer-watch - Bubbled from `<wsm-live-mics-card>` on Mixer Watch hover.
 */
export class WsmShowSidebar extends LitElement {
  static styles = wsmShowSidebarCss;

  @property({ attribute: false })
  public audio: ShowSidebarAudioTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: ShowSidebarSourcesTarget | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchTarget | null = null;

  @property({ attribute: false })
  public onViewEqInTuning?: (eqId: string) => void;

  private readonly notch = new ShowNotchController(this);

  private readonly audioSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.audio
        ? {
            availableChannels: this.audio.availableChannels,
            globalReferenceChannel: this.audio.globalReferenceChannel,
            slotsKey: buildLiveSlotsSnapshotKey(this.audio.getLiveSlots()),
          }
        : null,
  });
  private readonly workspaceSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.workspace
        ? {
            audioInputMode: this.workspace.audioInputMode,
            splWeighting: this.workspace.splWeighting,
            splAlertThresholds: this.workspace.splAlertThresholds,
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
  );

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.mixerSub.setSource(this.mixerWatch);
    this.sourcesSub.setSource(this.sources);
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources || !this.mixerWatch) {
      return nothing;
    }

    const audio = this.audio;
    const workspace = this.workspace;
    const sources = this.sources;
    const mixerWatch = this.mixerWatch;

    return html`
      <aside class="sidebar show-sidebar" data-testid="show-sidebar" data-doc-region="show-sidebar">
        <wsm-live-mics-card
          .audioInputMode=${workspace.audioInputMode}
          .availableChannels=${audio.availableChannels}
          .globalReferenceChannel=${audio.globalReferenceChannel}
          .splWeighting=${workspace.splWeighting}
          .selectedSourceId=${sources.selection.activeLiveId}
          .liveSlots=${audio.getLiveSlots()}
          .liveSources=${sources.live.getAll()}
          .splAlertThresholds=${workspace.splAlertThresholds}
          .mixerWatchEnabled=${mixerWatch.config.enabled}
          .mixerWatchChannelCount=${mixerWatch.enabledChannelCount}
          @open-mixer-watch=${() => mixerWatch.openModal()}
          @add-live-slot=${audio.addLiveSlot}
          @select-slot=${(e: CustomEvent<{ slotId: string }>) => {
            sources.selection.select(e.detail.slotId);
            audio.persistState('replace');
          }}
          @delete-slot=${(e: CustomEvent<{ slotId: string }>) =>
            audio.removeLiveSlot(e.detail.slotId)}
          @toggle-slot-visibility=${(e: CustomEvent<{ slotId: string; visible: boolean }>) =>
            audio.toggleSourceVisibility(e.detail.slotId, e.detail.visible)}
          @update-slot-meta=${(
            e: CustomEvent<{
              slotId: string;
              partial: Partial<
                Pick<
                  LiveMeasurementSlotConfig,
                  'name' | 'simulatorPreset' | 'measurementChannel' | 'referenceChannel'
                >
              >;
            }>,
          ) => audio.updateLiveSlotMeta(e.detail.slotId, e.detail.partial)}
          @update-slot-config=${(
            e: CustomEvent<{ slotId: string; partial: Partial<MeasurementPipelineConfig> }>,
          ) => audio.updateMeasurementConfig(e.detail.partial, e.detail.slotId)}
        ></wsm-live-mics-card>

        <wsm-ring-log-card
          .feedbackRingLog=${sources.live.getFeedbackRingLog()}
          .lastNotchConfirmation=${this.notch.lastNotchConfirmation ?? null}
          .canViewEqInTuning=${Boolean(this.onViewEqInTuning)}
          @apply-feedback-notch=${(e: CustomEvent<{ track: DetectedFeedbackTrack }>) =>
            this.notch.applyFeedbackNotch(sources, audio, e.detail.track)}
          @clear-ring-log=${() => {
            this.notch.dismissNotchConfirmation();
            sources.live.clearFeedbackRingLog();
          }}
          @view-eq-in-tuning=${(e: CustomEvent<{ eqId: string }>) =>
            this.onViewEqInTuning?.(e.detail.eqId)}
          @dismiss-notch-confirmation=${() => this.notch.dismissNotchConfirmation()}
        ></wsm-ring-log-card>

        <wsm-show-limits-card
          .splAlertThresholds=${workspace.splAlertThresholds}
          .resetLogArmed=${this.notch.resetLogArmed}
          @update-spl-thresholds=${(e: CustomEvent<{ partial: Partial<SplAlertThresholds> }>) => {
            workspace.updateSplThresholds(e.detail.partial);
            audio.persistState('none');
          }}
          @reset-show-log=${() => this.notch.armOrConfirmResetLog(() => audio.resetShowLog())}
          @export-spl-csv=${() => audio.exportSplCsv()}
        ></wsm-show-limits-card>
      </aside>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-show-sidebar': WsmShowSidebar;
  }
}
