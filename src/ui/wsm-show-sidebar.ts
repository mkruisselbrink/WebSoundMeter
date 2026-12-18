// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-show-sidebar>` encapsulating the desktop/tablet Live Show sidebar.
 */

import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { sbusControlsCss, sbusPanelsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import type { SourceStore } from '../sources/source-store.js';
import type { AudioSessionController } from './controllers/audio-session-controller.js';
import type { MixerWatchController } from './controllers/mixer-watch-controller.js';
import { type NotchConfirmationNotice, renderShowSidebar } from './show-sidebar-view.js';
import { wsmShowAndRingLogCss } from './styles/show-cards.css.js';
import type { WorkspaceLayoutController } from './workspace-store.js';

@customElement('wsm-show-sidebar')
/** Live Show sidebar web component rendering mic watch, feedback ring log, and SPL limits. */
export class WsmShowSidebar extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    sbusPopoverCss,
    wsmShowAndRingLogCss,
    css`
      :host {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        min-height: 0;
        box-sizing: border-box;
      }

      * {
        box-sizing: border-box;
      }

      .sidebar.show-sidebar {
        width: 340px;
        flex: 1;
        min-height: 0;
        background: var(--_sbus-bg-header, #0f172a);
        border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        padding: 10px;
      }

      /* Tablet Portrait (680px - 959px): Full-Width Charts Over 2-Column Show Control Deck */
      @media (max-width: 959px) and (min-width: 680px) {
        :host {
          width: 100%;
          height: 100%;
        }

        .sidebar.show-sidebar {
          width: 100%;
          border-left: 0;
          border-top: 1px solid var(--_sbus-border-subtle, #1e293b);
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
          grid-auto-rows: min-content;
          align-items: start;
          gap: 10px;
          overflow-y: auto;
        }

        .sidebar.show-sidebar > .sbus-form-section {
          margin-bottom: 0;
        }

        .sidebar.show-sidebar > .card-live-mics {
          grid-column: 1;
          grid-row: 1 / span 2;
        }

        .sidebar.show-sidebar > .card-ring-log {
          grid-column: 2;
          grid-row: 1;
        }

        .sidebar.show-sidebar > .card-show-limits {
          grid-column: 2;
          grid-row: 2;
        }
      }
    `,
  ];

  @property({ attribute: false })
  public audio: AudioSessionController | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutController | null = null;

  @property({ attribute: false })
  public sources: SourceStore | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchController | null = null;

  @property({ attribute: false })
  public onViewEqInTuning?: (eqId: string) => void;

  @state()
  private resetLogArmed = false;

  @state()
  private lastNotchConfirmation: NotchConfirmationNotice | null = null;

  private resetArmTimer: number | null = null;

  private readonly audioSub = new StoreSubscriptionController(this, null);
  private readonly workspaceSub = new StoreSubscriptionController(this, null);
  private readonly mixerSub = new StoreSubscriptionController(this, null);
  private readonly sourcesSub = new StoreSubscriptionController(this, null);

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.resetArmTimer !== null) {
      window.clearTimeout(this.resetArmTimer);
      this.resetArmTimer = null;
    }
  }

  private handleResetShowLogClick(): void {
    if (!this.resetLogArmed) {
      this.resetLogArmed = true;
      if (this.resetArmTimer !== null) window.clearTimeout(this.resetArmTimer);
      this.resetArmTimer = window.setTimeout(() => {
        this.resetLogArmed = false;
        this.resetArmTimer = null;
      }, 4000);
      return;
    }
    if (this.resetArmTimer !== null) {
      window.clearTimeout(this.resetArmTimer);
      this.resetArmTimer = null;
    }
    this.resetLogArmed = false;
    this.audio?.resetShowLog();
  }

  private handleApplyFeedbackNotch(track: DetectedFeedbackTrack): void {
    if (!this.sources) return;
    const eqId = this.sources.applyFeedbackNotchToEq(track);
    this.audio?.persistState('none');
    const eq = this.sources.getEqSources().find((e) => e.id === eqId);
    const matchingBand = eq?.bands.find(
      (b) => Math.abs(b.frequency - track.frequencyHz) / Math.max(1, track.frequencyHz) < 0.05,
    );
    const freqLabel =
      track.frequencyHz >= 1000
        ? `${(track.frequencyHz / 1000).toFixed(2)} kHz`
        : `${Math.round(track.frequencyHz)} Hz`;
    const cutDb = matchingBand?.gainDb ?? -6;
    const qVal = matchingBand?.q ?? 24;
    this.lastNotchConfirmation = {
      eqId,
      summary: `Notch EQ: ${freqLabel} · ${cutDb.toFixed(0)} dB · Q ${Math.round(qVal)}`,
    };
  }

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

    return renderShowSidebar({
      audioInputMode: this.workspace.audioInputMode,
      availableChannels: this.audio.availableChannels,
      globalReferenceChannel: this.audio.globalReferenceChannel,
      splWeighting: this.workspace.splWeighting,
      popoverRoot: this.renderRoot,
      selectedSourceId: this.sources.getActiveLiveSourceId(),
      liveSlots: this.audio.engine?.getLiveSlots() ?? [],
      liveSources: this.sources.getLiveSources(),
      feedbackRingLog: this.sources.getFeedbackRingLog(),
      splAlertThresholds: this.workspace.splAlertThresholds,
      mixerWatchEnabled: this.mixerWatch.config.enabled,
      mixerWatchChannelCount: this.mixerWatch.enabledChannelCount,
      resetLogArmed: this.resetLogArmed,
      lastNotchConfirmation: this.lastNotchConfirmation,
      onViewEqInTuning: this.onViewEqInTuning,
      onDismissNotchConfirmation: () => {
        this.lastNotchConfirmation = null;
      },
      onOpenMixerWatch: () => this.mixerWatch?.openModal(),
      onAddLiveSource: this.audio.addLiveSlot,
      onSelectSlot: (slotId) => {
        this.sources?.setSelectedSourceId(slotId);
        this.audio?.persistState('replace');
      },
      onDeleteSlot: (slotId) => this.audio?.removeLiveSlot(slotId),
      onToggleSlotVisibility: (id, vis) => this.audio?.toggleSourceVisibility(id, vis),
      onUpdateSlotMeta: (slotId, partial) => this.audio?.updateLiveSlotMeta(slotId, partial),
      onUpdateSlotConfig: (slotId, partial) => this.audio?.updateMeasurementConfig(partial, slotId),
      onSlotFeedbackModeChange: (slotId, mode) =>
        this.audio?.updateMeasurementConfig({ feedbackMode: mode }, slotId),
      onApplyFeedbackNotch: (track) => this.handleApplyFeedbackNotch(track),
      onClearFeedbackRingLog: () => {
        this.lastNotchConfirmation = null;
        this.sources?.clearFeedbackRingLog();
      },
      onUpdateSplThresholds: (partial) => {
        this.workspace?.updateSplThresholds(partial);
        this.audio?.persistState('none');
      },
      onResetShowLog: () => this.handleResetShowLogClick(),
      onExportSplCsv: () => this.audio?.exportSplCsv(),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-show-sidebar': WsmShowSidebar;
  }
}
