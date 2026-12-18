// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-mobile-show-deck>` for handheld phone Live Show monitoring.
 */

import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { LitElement, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import '../charts/chart-panel.js';
import type { DetectedFeedbackTrack } from '../dsp/feedback-detector.js';
import type { SourceStore } from '../sources/source-store.js';
import type { AudioSessionController } from './controllers/audio-session-controller.js';
import type { MixerWatchController } from './controllers/mixer-watch-controller.js';
import { type MobileShowTab, renderMobileShowWorkspace } from './show-mobile-view.js';
import type { NotchConfirmationNotice } from './show-sidebar-view.js';
import { wsmShowAndRingLogCss } from './styles/show-cards.css.js';
import type { WorkspaceLayoutController } from './workspace-store.js';

@customElement('wsm-mobile-show-deck')
/** Handheld Show Mode web component presenting SPL scoreboard, tab panel, and ring alerts. */
export class WsmMobileShowDeck extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    sbusTopbarCss,
    wsmShowAndRingLogCss,
    css`
      :host {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
        box-sizing: border-box;
      }

      * {
        box-sizing: border-box;
      }

      .mobile-show-shell {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
        background: var(--_sbus-bg-app, #060911);
      }

      .mobile-spl-hero {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 8px 8px 4px;
        padding: 10px 12px;
        background: var(--_sbus-bg-panel);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-lg, 6px);
        flex-shrink: 0;
      }

      .mobile-spl-hero.alert-warn {
        border-color: #f59e0b;
        background: rgba(245, 158, 11, 0.11);
      }

      .mobile-spl-hero.alert-limit {
        border-color: #ef4444;
        background: rgba(239, 68, 68, 0.15);
      }

      .mobile-spl-hero-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }

      .mobile-spl-hero-reading {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }

      .mobile-spl-hero-value {
        font-family: var(--_sbus-font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-size: 28px;
        line-height: 1.08;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: var(--_sbus-accent-bright);
        white-space: nowrap;
      }

      .mobile-spl-hero.alert-warn .mobile-spl-hero-value {
        color: #fbbf24;
      }

      .mobile-spl-hero.alert-limit .mobile-spl-hero-value {
        color: #f87171;
      }

      .mobile-spl-mic-tag {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11.5px;
        color: #cbd5e1;
        min-width: 0;
      }

      .mobile-spl-mic-tag > span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .mobile-wake-badge {
        font-size: 10px;
        font-weight: 600;
        padding: 1px 5px;
        border-radius: 4px;
        background: rgba(16, 185, 129, 0.15);
        border: 1px solid rgba(52, 211, 153, 0.35);
        color: #34d399;
        flex-shrink: 0;
      }

      .mobile-spl-hero-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
        flex-shrink: 0;
      }

      .mobile-spl-weight-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-block-size: 32px;
        padding: 4px 10px;
        background: var(--_sbus-bg-elevated);
        border: 1px solid var(--_sbus-border-strong);
        border-radius: var(--_sbus-radius-md, 4px);
        font-size: 11.5px;
        font-weight: 600;
        color: var(--_sbus-text-primary);
        cursor: pointer;
      }

      .mobile-spl-kpi-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        padding-top: 7px;
        border-top: 1px solid var(--_sbus-border-subtle);
        font-family: var(--_sbus-font-mono, monospace);
        font-variant-numeric: tabular-nums;
      }

      .mobile-spl-kpi {
        display: flex;
        flex-direction: column;
        gap: 1px;
      }

      .mobile-spl-kpi span {
        font-family: var(--_sbus-font-sans, sans-serif);
        font-size: 9.5px;
        font-weight: 600;
        text-transform: uppercase;
        color: #94a3b8;
      }

      .mobile-spl-kpi strong {
        font-size: 12px;
        color: #f8fafc;
        white-space: nowrap;
      }

      .mobile-ring-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin: 2px 8px 4px;
        padding: 6px 8px;
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.14);
        border: 1px solid #f59e0b;
        flex-shrink: 0;
      }

      .mobile-ring-banner.crit {
        background: rgba(239, 68, 68, 0.18);
        border-color: #ef4444;
      }

      .mobile-ring-banner-jump {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        min-width: 0;
        padding: 2px 4px;
        border: 0;
        background: transparent;
        text-align: left;
        cursor: pointer;
        color: inherit;
      }

      .mobile-ring-banner-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
        font-size: 11px;
        color: #cbd5e1;
      }

      .mobile-ring-banner-text strong {
        font-size: 12.5px;
        color: #ffffff;
      }

      .mobile-show-stage {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        padding: 4px 8px 8px;
        overflow: hidden;
      }

      .mobile-show-stage > chart-panel {
        min-height: 0;
      }

      .mobile-show-scroll-pane {
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: 8px;
        scroll-padding-bottom: calc(56px + env(safe-area-inset-bottom, 0px));
      }

      .mobile-show-scroll-pane .ring-log-list {
        max-height: none;
      }

      .mobile-show-scroll-pane > .sbus-form-section {
        margin-bottom: 0;
      }

      .mobile-show-tablist {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        background: var(--_sbus-bg-panel);
        border-top: 1px solid var(--_sbus-border-subtle);
        padding-inline: max(4px, env(safe-area-inset-left, 0px))
          max(4px, env(safe-area-inset-right, 0px));
        padding-bottom: max(4px, env(safe-area-inset-bottom, 0px));
        flex-shrink: 0;
      }

      /* Guard installed Android PWAs where edge-to-edge standalone windows can report
         env(safe-area-inset-bottom) === 0px behind the system bottom navigation bar. */
      @media (display-mode: standalone) and (pointer: coarse) {
        .mobile-show-tablist {
          padding-bottom: max(24px, env(safe-area-inset-bottom, 0px));
        }
      }

      .mobile-show-tablist > [role='tab'] {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-block-size: 46px;
        padding: 8px 4px;
        border: 0;
        border-radius: 0;
        background: transparent;
        color: #94a3b8;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
      }

      .mobile-show-tablist > [role='tab'][aria-selected='true'] {
        color: var(--_sbus-accent-bright);
        background: var(--_sbus-accent-bg);
      }

      .mobile-show-tablist > [role='tab'][aria-selected='true']::before {
        content: '';
        position: absolute;
        inset: 0 10px auto 10px;
        border-block-start: 3px solid var(--_sbus-accent-bright);
      }

      .mobile-tab-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-inline-size: 18px;
        padding: 0 5px;
        border-radius: 999px;
        font-family: var(--_sbus-font-mono, monospace);
        font-size: 10.5px;
        background: var(--_sbus-bg-elevated);
        color: var(--_sbus-text-secondary);
      }

      .mobile-tab-count.active-ring {
        background: #ef4444;
        color: #ffffff;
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
  private activeTab: MobileShowTab = 'rta';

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

    const allSources = this.sources.getAllSources();
    const chartSources = allSources.filter((s) => s.kind !== 'stored' && s.kind !== 'union');
    const activeEq = this.sources.getActiveEq();
    const activeLiveId = this.sources.getActiveLiveSourceId();
    const activeLiveSource = this.sources.getLiveSource(activeLiveId);
    const liveSlots = this.audio.engine?.getLiveSlots() ?? [];
    const activeLiveSlot = this.audio.engine?.getLiveSlot(activeLiveId) ?? liveSlots[0];

    return renderMobileShowWorkspace({
      activeTab: this.activeTab,
      audioInputMode: this.workspace.audioInputMode,
      availableChannels: this.audio.availableChannels,
      globalReferenceChannel: this.audio.globalReferenceChannel,
      splWeighting: this.workspace.splWeighting,
      splTime: this.workspace.splTime,
      levels: activeLiveSource?.levels,
      activeSlotName: activeLiveSlot?.name ?? 'Live Measurement',
      activeSlotColor: activeLiveSlot?.color ?? '#38bdf8',
      isHardwareDisconnected: this.audio.isHardwareDisconnected,
      wakeLockActive: this.audio.wakeLockActive,
      popoverRoot: this.renderRoot,
      selectedSourceId: activeLiveId,
      liveSlots,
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
      chartSources,
      extraFeedbackTracks: this.sources.getMixerOnlyFeedbackTracks(),
      eqBands: activeEq ? activeEq.bands : null,
      onSelectTab: (tab) => {
        this.activeTab = tab;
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
      onSplWeightingChange: (curve) => {
        this.workspace?.setSplWeighting(curve);
        this.audio?.persistState('replace');
      },
      onSplTimeChange: (time) => {
        this.workspace?.setSplTime(time);
        this.audio?.persistState('replace');
      },
      onSplWindowChange: (windowSec) => this.audio?.setSplHistoryWindow(windowSec),
      onEqBandDrag: (e) => {
        const { bandIndex, frequency, gainDb, q } = e.detail;
        this.sources?.dragActiveEqBand(bandIndex, frequency, gainDb, q);
      },
      onEqBandDragEnd: () => this.sources?.endEqBandDrag(),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-mobile-show-deck': WsmMobileShowDeck;
  }
}
