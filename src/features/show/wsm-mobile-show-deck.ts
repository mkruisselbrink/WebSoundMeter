// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-mobile-show-deck>` for handheld phone Live Show monitoring (`< 680 px`).
 */

import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { renderChevronDownSvg } from 'stagebus/ui/icons';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import '../../charts/wsm-chart-column.js';
import type { DetectedFeedbackTrack } from '../../domain/feedback/types.js';
import type { MeasurementPipelineConfig } from '../../domain/measurement/measurement-config.js';
import { resolveEqDspConfig } from '../../domain/sources/eq-source.js';
import type { LiveMeasurementSlotConfig } from '../../domain/sources/live-slot.js';
import {
  evaluateShowComplianceSummary,
  isSilenceFloorDb,
} from '../../domain/spl/spl-compliance.js';
import type { MeterIntegrationTime, WeightingCurve } from '../../domain/spl/metering-types.js';
import type {
  SplAlertThresholds,
  SplHistoryWindowSec,
} from '../../domain/spl/spl-history-types.js';
import type { PlotType } from '../../domain/workspace/types.js';
import {
  type MixerWatchTarget,
  type MobileShowDeckSourcesTarget,
  type SlotSessionTarget,
  type SplSessionTarget,
  type WorkspaceLayoutTarget,
  buildLiveSlotsSnapshotKey,
} from '../../shared-ui/controller-contracts.js';

/** Narrow audio contract required by `<wsm-mobile-show-deck>`. */
export type MobileShowDeckAudioTarget = SlotSessionTarget & SplSessionTarget;
import {
  formatFrequencyHzOrKhz,
  formatSignedDb,
  formatSplReadout,
} from '../../shared-ui/format.js';
import '../../shared-ui/wsm-ring-log-card.js';
import type { WsmSplConfigPopover } from '../../shared-ui/wsm-spl-config-popover.js';
import '../../shared-ui/wsm-spl-config-popover.js';
import {
  type MobileShowTab,
  nextMobileShowTabByKey,
  pickPrimaryActiveRing,
} from './mobile-show-tabs.js';
import { ShowNotchController } from './show-notch-controller.js';
import './wsm-live-mics-card.js';
import { wsmMobileShowDeckCss } from './wsm-mobile-show-deck.css.js';
import './wsm-show-limits-card.js';

@customElement('wsm-mobile-show-deck')
/**
 * Handheld Show Mode web component presenting SPL scoreboard, tab panel, and ring alerts.
 *
 * @fires prefetch-mixer-watch - Bubbled from `<wsm-live-mics-card>` on Mixer Watch hover.
 */
export class WsmMobileShowDeck extends LitElement {
  static styles = wsmMobileShowDeckCss;

  @property({ attribute: false })
  public audio: MobileShowDeckAudioTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: MobileShowDeckSourcesTarget | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchTarget | null = null;

  @property({ attribute: false })
  public onViewEqInTuning?: (eqId: string) => void;

  @state()
  private activeTab: MobileShowTab = 'rta';

  private readonly notch = new ShowNotchController(this);

  private readonly audioSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.audio
        ? {
            availableChannels: this.audio.availableChannels,
            globalReferenceChannel: this.audio.globalReferenceChannel,
            isHardwareDisconnected: this.audio.isHardwareDisconnected,
            wakeLockActive: this.audio.wakeLockActive,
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
            splTime: this.workspace.splTime,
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
  private readonly sourcesSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.sources
        ? {
            liveRevision: this.sources.liveRevision,
            selectedId: this.sources.selection.selectedId,
            activeLiveId: this.sources.selection.activeLiveId,
            eq: this.sources.authored.eq,
          }
        : null,
  });

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.mixerSub.setSource(this.mixerWatch);
    this.sourcesSub.setSource(this.sources);
  }

  private readonly handleTabKeydown = (e: KeyboardEvent): void => {
    const next = nextMobileShowTabByKey(this.activeTab, e.key);
    if (!next) return;
    e.preventDefault();
    this.activeTab = next;
    const list = e.currentTarget as HTMLElement | null;
    const btn = list?.querySelector(`#mobile-show-tab-${next}`) as HTMLButtonElement | null;
    btn?.focus();
  };

  protected render(): TemplateResult | typeof nothing {
    if (!this.audio || !this.workspace || !this.sources || !this.mixerWatch) {
      return nothing;
    }

    const audio = this.audio;
    const workspace = this.workspace;
    const sources = this.sources;
    const mixerWatch = this.mixerWatch;

    const allSources = sources.getAllSources();
    const chartSources = allSources.filter((s) => s.kind !== 'stored' && s.kind !== 'union');
    const activeEq = sources.selection.getActiveEq();
    const activeLiveId = sources.selection.activeLiveId;
    const activeLiveSource = sources.live.get(activeLiveId);
    const liveSlots = audio.getLiveSlots();
    const activeLiveSlot = audio.getLiveSlot(activeLiveId) ?? liveSlots[0];
    const activeSlotName = activeLiveSlot?.name ?? 'Live Measurement';
    const activeSlotColor = activeLiveSlot?.color ?? '#38bdf8';

    const disconnected = audio.isHardwareDisconnected;
    const thresholds = workspace.splAlertThresholds;
    const summary = evaluateShowComplianceSummary({
      levels: activeLiveSource?.levels,
      allLiveSources: sources.live.getAll(),
      thresholds,
      workspaceMode: 'show',
      splWeighting: workspace.splWeighting,
      splTime: workspace.splTime,
      isHardwareDisconnected: disconnected,
    });

    const {
      monitoredDb,
      worstSourceName,
      isLimit,
      isWarn,
      currentSpl,
      currentPeak,
      laeq1m,
      laeq15m,
      cMinusADb,
    } = summary;

    const alertClass = isLimit ? 'alert-limit' : isWarn ? 'alert-warn' : '';
    const badgeTitle =
      worstSourceName && (isLimit || isWarn)
        ? `Worst-case compliance: ${worstSourceName} (${monitoredDb.toFixed(1)} dB)`
        : nothing;
    const statusBadge = disconnected
      ? html`<span class="sbus-lcd-badge" data-testid="spl-status-badge">○ OFF</span>`
      : isLimit
        ? html`<span class="sbus-lcd-badge limit" data-testid="spl-status-badge" title=${badgeTitle}
            >◆ LIMIT</span
          >`
        : isWarn
          ? html`<span
              class="sbus-lcd-badge warn"
              data-testid="spl-status-badge"
              title=${badgeTitle}
              >▲ WARN</span
            >`
          : html`<span class="sbus-lcd-badge ok" data-testid="spl-status-badge">● OK</span>`;

    const cMinusAText =
      disconnected || isSilenceFloorDb(laeq1m) ? '—' : formatSignedDb(cMinusADb, ' dB');

    const feedbackRingLog = sources.live.getFeedbackRingLog();
    const activeRingCount = feedbackRingLog.filter(
      (t) => t.state === 'feedback' || t.state === 'ringing',
    ).length;
    const totalRingCount = feedbackRingLog.length;
    const topActiveRing = pickPrimaryActiveRing(feedbackRingLog);
    const showRingBanner =
      topActiveRing !== null && (this.activeTab === 'rta' || this.activeTab === 'history');

    const activeChartPlotType: PlotType | null =
      this.activeTab === 'rta' ? 'rta' : this.activeTab === 'history' ? 'spl-history' : null;

    return html`
      <div
        class="mobile-show-shell"
        data-testid="mobile-show-shell"
        data-doc-region="mobile-show-shell"
      >
        <section
          class="mobile-spl-hero ${alertClass}"
          data-testid="spl-meter-bar"
          data-doc-region="mobile-spl-hero"
          aria-label="Broadband SPL & Show Compliance Scoreboard"
        >
          <div class="mobile-spl-hero-top">
            <div class="mobile-spl-hero-reading">
              <span class="mobile-spl-hero-value" data-testid="spl-main-value"
                >${formatSplReadout(currentSpl, disconnected)} dB${workspace.splWeighting}</span
              >
              <div class="mobile-spl-mic-tag">
                <span
                  class="source-color-dot"
                  style=${styleMap({ backgroundColor: activeSlotColor })}
                ></span>
                <span>${activeSlotName}</span>
                <span
                  class="mobile-wake-badge"
                  data-testid="wake-lock-badge"
                  ?hidden=${!audio.wakeLockActive}
                  title="Screen Wake Lock active — display stays awake during Show Mode"
                  >☀ Awake</span
                >
              </div>
            </div>

            <div class="mobile-spl-hero-actions">
              ${statusBadge}
              <button
                type="button"
                class="mobile-spl-weight-btn"
                data-testid="btn-spl-popover"
                aria-label="SPL Weighting and Integration Time"
                aria-expanded="false"
                @click=${(e: Event) => {
                  const btn = e.currentTarget as HTMLElement;
                  const pop = this.renderRoot.querySelector(
                    'wsm-spl-config-popover',
                  ) as WsmSplConfigPopover | null;
                  pop?.toggle(btn);
                }}
              >
                <span>dB${workspace.splWeighting} · ${workspace.splTime}</span>
                ${renderChevronDownSvg()}
              </button>
            </div>
          </div>

          <div class="mobile-spl-kpi-strip" data-testid="spl-show-compliance-metrics">
            <div class="mobile-spl-kpi">
              <span>${thresholds.metric}</span>
              <strong
                >${formatSplReadout(laeq15m, disconnected)} / ${thresholds.limitDb.toFixed(0)}
                dB</strong
              >
            </div>
            <div class="mobile-spl-kpi">
              <span>LC − LA</span>
              <strong>${cMinusAText}</strong>
            </div>
            <div class="mobile-spl-kpi">
              <span>Peak</span>
              <strong>${formatSplReadout(currentPeak, disconnected)} dB</strong>
            </div>
          </div>

          <wsm-spl-config-popover
            spl-weighting=${workspace.splWeighting}
            spl-time=${workspace.splTime}
            @spl-weighting-change=${(e: CustomEvent<{ weighting: WeightingCurve }>) => {
              workspace.setSplWeighting(e.detail.weighting);
              audio.persistState('replace');
            }}
            @spl-time-change=${(e: CustomEvent<{ time: MeterIntegrationTime }>) => {
              workspace.setSplTime(e.detail.time);
              audio.persistState('replace');
            }}
          ></wsm-spl-config-popover>
        </section>

        ${
          showRingBanner && topActiveRing
            ? html`
                <div
                  class="mobile-ring-banner ${topActiveRing.state === 'feedback' ? 'crit' : 'warn'}"
                  data-testid="mobile-ring-alert-banner"
                >
                  <button
                    type="button"
                    class="mobile-ring-banner-jump"
                    @click=${() => {
                      this.activeTab = 'rings';
                    }}
                  >
                    <span
                      class="ring-severity-badge ${
                        topActiveRing.state === 'feedback' ? 'crit' : 'warn'
                      }"
                      >${topActiveRing.state === 'feedback' ? '◆' : '▲'}</span
                    >
                    <span class="mobile-ring-banner-text">
                      <strong>
                        ${formatFrequencyHzOrKhz(topActiveRing.frequencyHz)}
                        ${
                          topActiveRing.culprit
                            ? ` · ${topActiveRing.culprit.channelName} (${topActiveRing.culprit.confidencePct}%)`
                            : ''
                        }
                      </strong>
                      <span>ISO ${topActiveRing.isoBandLabel} · ${topActiveRing.musicalNote}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs btn-notch-eq"
                    @click=${() => this.notch.applyFeedbackNotch(sources, audio, topActiveRing)}
                  >
                    Notch EQ
                  </button>
                </div>
              `
            : nothing
        }

        <main
          class="mobile-show-stage"
          role="tabpanel"
          aria-labelledby="mobile-show-tab-${this.activeTab}"
        >
          ${
            activeChartPlotType !== null
              ? html`
                  <wsm-chart-column
                    compact
                    hidePlotTypeSelector
                    .plotTypes=${[activeChartPlotType]}
                    .sources=${chartSources}
                    .extraFeedbackTracks=${sources.live.getMixerOnlyFeedbackTracks()}
                    .eqBands=${activeEq && !resolveEqDspConfig(activeEq).muted ? activeEq.bands : null}
                    .splAlertThresholds=${workspace.splAlertThresholds}
                    @chart-plot-type-change=${(
                      e: CustomEvent<{ idx: number; plotType: PlotType }>,
                    ) => {
                      if (e.detail.plotType === 'spl-history') {
                        this.activeTab = 'history';
                      } else if (e.detail.plotType === 'rta') {
                        this.activeTab = 'rta';
                      }
                    }}
                    @spl-window-change=${(e: CustomEvent<{ windowSec: SplHistoryWindowSec }>) =>
                      audio.setSplHistoryWindow(e.detail.windowSec)}
                    @eq-band-drag=${(
                      e: CustomEvent<{
                        bandIndex: number;
                        frequency: number;
                        gainDb: number;
                        q?: number;
                      }>,
                    ) => {
                      const { bandIndex, frequency, gainDb, q } = e.detail;
                      sources.authored.dragActiveEqBand(bandIndex, frequency, gainDb, q);
                    }}
                    @eq-band-drag-end=${() => sources.authored.endEqDrag()}
                  ></wsm-chart-column>
                `
              : this.activeTab === 'rings'
                ? html`
                    <div class="mobile-show-scroll-pane">
                      <wsm-ring-log-card
                        .feedbackRingLog=${feedbackRingLog}
                        .lastNotchConfirmation=${this.notch.lastNotchConfirmation ?? null}
                        .canViewEqInTuning=${Boolean(this.onViewEqInTuning)}
                        @apply-feedback-notch=${(
                          e: CustomEvent<{ track: DetectedFeedbackTrack }>,
                        ) => this.notch.applyFeedbackNotch(sources, audio, e.detail.track)}
                        @clear-ring-log=${() => {
                          this.notch.dismissNotchConfirmation();
                          sources.live.clearFeedbackRingLog();
                        }}
                        @view-eq-in-tuning=${(e: CustomEvent<{ eqId: string }>) =>
                          this.onViewEqInTuning?.(e.detail.eqId)}
                        @dismiss-notch-confirmation=${() => this.notch.dismissNotchConfirmation()}
                      ></wsm-ring-log-card>
                    </div>
                  `
                : html`
                    <div class="mobile-show-scroll-pane">
                      <wsm-live-mics-card
                        .audioInputMode=${workspace.audioInputMode}
                        .availableChannels=${audio.availableChannels}
                        .globalReferenceChannel=${audio.globalReferenceChannel}
                        .splWeighting=${workspace.splWeighting}
                        .selectedSourceId=${activeLiveId}
                        .liveSlots=${liveSlots}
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
                        @toggle-slot-visibility=${(
                          e: CustomEvent<{ slotId: string; visible: boolean }>,
                        ) => audio.toggleSourceVisibility(e.detail.slotId, e.detail.visible)}
                        @update-slot-meta=${(
                          e: CustomEvent<{
                            slotId: string;
                            partial: Partial<
                              Pick<
                                LiveMeasurementSlotConfig,
                                | 'name'
                                | 'simulatorPreset'
                                | 'measurementChannel'
                                | 'referenceChannel'
                              >
                            >;
                          }>,
                        ) => audio.updateLiveSlotMeta(e.detail.slotId, e.detail.partial)}
                        @update-slot-config=${(
                          e: CustomEvent<{
                            slotId: string;
                            partial: Partial<MeasurementPipelineConfig>;
                          }>,
                        ) => audio.updateMeasurementConfig(e.detail.partial, e.detail.slotId)}
                      ></wsm-live-mics-card>

                      <wsm-show-limits-card
                        .splAlertThresholds=${workspace.splAlertThresholds}
                        .resetLogArmed=${this.notch.resetLogArmed}
                        @update-spl-thresholds=${(
                          e: CustomEvent<{ partial: Partial<SplAlertThresholds> }>,
                        ) => {
                          workspace.updateSplThresholds(e.detail.partial);
                          audio.persistState('none');
                        }}
                        @reset-show-log=${() =>
                          this.notch.armOrConfirmResetLog(() => audio.resetShowLog())}
                        @export-spl-csv=${() => audio.exportSplCsv()}
                      ></wsm-show-limits-card>
                    </div>
                  `
          }
        </main>

        <div
          class="mobile-show-tablist"
          role="tablist"
          aria-label="Live Show Views"
          data-testid="mobile-show-tablist"
          @keydown=${this.handleTabKeydown}
        >
          ${(
            [
              ['rta', 'Spectrum', 'mobile-tab-rta'],
              ['history', 'SPL Trend', 'mobile-tab-history'],
              ['rings', 'Rings', 'mobile-tab-rings'],
              ['mics', 'Mics & Cal', 'mobile-tab-mics'],
            ] as const
          ).map(
            ([tab, label, testId]) => html`
              <button
                type="button"
                role="tab"
                id="mobile-show-tab-${tab}"
                data-testid=${testId}
                aria-selected=${String(this.activeTab === tab)}
                tabindex=${this.activeTab === tab ? '0' : '-1'}
                @click=${() => {
                  this.activeTab = tab;
                }}
              >
                <span>${label}</span>
                ${
                  tab === 'rings'
                    ? html`<span
                        class="mobile-tab-count ${activeRingCount > 0 ? 'active-ring' : ''}"
                        >${totalRingCount}</span
                      >`
                    : nothing
                }
              </button>
            `,
          )}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-mobile-show-deck': WsmMobileShowDeck;
  }
}
