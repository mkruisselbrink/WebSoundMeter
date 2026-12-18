// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Main Application Shell (`<web-sound-meter-app>` Lit 3 Web Component), composing
 * `AudioSessionController`, `MixerWatchController`, `WorkspaceLayoutController`,
 * `SourceStore`, and coarse-grained region custom elements.
 */

import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import { ShellWindowController, StoreSubscriptionController } from 'stagebus/ui/controllers';
import { hasOpenPopover } from 'stagebus/ui/popover';
import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import '../charts/wsm-chart-panel.js';
import type {
  LayoutPreset,
  PlotType,
  UrlViewState,
  WorkspaceMode,
} from '../domain/workspace/types.js';
import type { SplHistoryWindowSec } from '../dsp/spl-history.js';
import { resolveEqDspConfig } from '../domain/sources/eq-source.js';
import { SourceStore } from '../state/source-store.js';
import { loadWorkspaceSession } from '../persistence/workspace-session.js';
import { appShellStyles } from './app-shell.css.js';
import { AudioSessionController } from './controllers/audio-session-controller.js';
import { MixerWatchController } from './controllers/mixer-watch-controller.js';
import { WorkspaceLayoutController } from './controllers/workspace-layout-controller.js';
import {
  WSM_GITHUB_REPO_URL,
  WSM_HELP_ATTRIBUTION,
  WSM_HELP_FOOTER_NOTE,
  WSM_HELP_RESOURCES,
  WSM_HELP_SHORTCUTS,
  WSM_HELP_SUMMARY,
} from './help-content.js';
import { dispatchAppKeydown } from './keyboard-shortcuts.js';
import { lazyElement } from './lazy-element.js';
import '../features/topbar/wsm-topbar.js';
import { parseUrlViewState, syncBrowserUrlState } from './url-state.js';
import '../features/tuning/wsm-tuning-sidebar.js';
import type { WsmTuningSidebar } from '../features/tuning/wsm-tuning-sidebar.js';

@customElement('web-sound-meter-app')
/**
 * Root application shell component coordinating audio sessions, layout state, and region panels.
 */
export class WebSoundMeterApp extends LitElement {
  static styles = appShellStyles;

  public readonly sourceStore = new SourceStore();
  public readonly workspace = new WorkspaceLayoutController();
  public readonly mixerWatch = new MixerWatchController((nextCfg) => {
    this.audio.syncMixerWatchToEngine(nextCfg);
  });
  public readonly audio = new AudioSessionController(
    this.workspace,
    this.sourceStore,
    this.mixerWatch,
  );

  @state()
  private helpModalOpen = false;

  private idlePrefetchId: number | null = null;
  private idlePrefetchUsesIdleCallback = false;

  private readonly shellWindow = new ShellWindowController(this, {
    mediaQuery: '(max-width: 679px)',
    observeWco: observeWindowControlsOverlay,
    observeSwUpdate: observeServiceWorkerUpdate,
    onFlushPersistence: () => this.audio.flushPendingPersistence(),
    onKeyDown: (e) => this.handleKeyDown(e),
    onPopState: () => this.handlePopState(),
  });

  // Subscribe shell to top-level chart/banner slices
  protected readonly audioSub = new StoreSubscriptionController(this, this.audio);
  protected readonly workspaceSub = new StoreSubscriptionController(this, this.workspace);
  protected readonly sourcesSub = new StoreSubscriptionController(this, this.sourceStore);

  connectedCallback(): void {
    super.connectedCallback();

    const session = loadWorkspaceSession();
    const searchStr = typeof window !== 'undefined' ? window.location.search : '';
    const initialUrl = this.workspace.hydrateFromSessionAndUrl(session, searchStr);

    this.mixerWatch.hydrate(session.mixerWatch);
    this.sourceStore.setSelectedSourceId(initialUrl.selectedSourceId);
    this.audio.connect(session, initialUrl.simulatorPreset);
    syncBrowserUrlState(this.getUrlViewState(), 'replace');
  }

  protected firstUpdated(): void {
    if (typeof window === 'undefined') return;
    const prefetch = () => {
      this.idlePrefetchId = null;
      void lazyElement('wsm-show-sidebar', () => import('../features/show/wsm-show-sidebar.js'));
      void lazyElement(
        'wsm-mobile-show-deck',
        () => import('../features/show/wsm-mobile-show-deck.js'),
      );
      void lazyElement(
        'wsm-mixer-watch-modal',
        () => import('../features/mixer-watch/wsm-mixer-watch-modal.js'),
      );
      void lazyElement(
        'wsm-eq-inspector',
        () => import('../features/tuning/inspectors/eq/wsm-eq-inspector.js'),
      );
      void lazyElement(
        'wsm-advanced-settings',
        () => import('../features/tuning/inspectors/calibration/wsm-advanced-settings.js'),
      );
      void lazyElement('sbus-help-modal', () => import('stagebus/define/sbus-help-modal'));
    };

    if (typeof window.requestIdleCallback === 'function') {
      this.idlePrefetchUsesIdleCallback = true;
      this.idlePrefetchId = window.requestIdleCallback(prefetch, { timeout: 2000 });
    } else {
      this.idlePrefetchUsesIdleCallback = false;
      this.idlePrefetchId = window.setTimeout(prefetch, 1500);
    }
  }

  protected willUpdate(): void {
    if (this.workspace.workspaceMode === 'show') {
      const isMobileShow = this.shellWindow.mediaMatches;
      void lazyElement(
        isMobileShow ? 'wsm-mobile-show-deck' : 'wsm-show-sidebar',
        isMobileShow
          ? () => import('../features/show/wsm-mobile-show-deck.js')
          : () => import('../features/show/wsm-show-sidebar.js'),
      );
    }
    if (this.mixerWatch.modalOpen) {
      void lazyElement(
        'wsm-mixer-watch-modal',
        () => import('../features/mixer-watch/wsm-mixer-watch-modal.js'),
      );
    }
    if (this.helpModalOpen) {
      void lazyElement('sbus-help-modal', () => import('stagebus/define/sbus-help-modal'));
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.idlePrefetchId !== null && typeof window !== 'undefined') {
      if (this.idlePrefetchUsesIdleCallback && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(this.idlePrefetchId);
      } else {
        window.clearTimeout(this.idlePrefetchId);
      }
      this.idlePrefetchId = null;
    }
    this.audio.disconnect();
  }

  private getUrlViewState(): UrlViewState {
    const activeSlot = this.audio.engine?.getLiveSlot(this.sourceStore.getActiveLiveSourceId());
    return this.workspace.buildUrlViewState({
      simulatorPreset: activeSlot?.simulatorPreset ?? 'pa-room-modes',
      selectedSourceId: this.sourceStore.getSelectedSourceId(),
    });
  }

  private setWorkspaceMode(mode: WorkspaceMode): void {
    if (!this.workspace.switchWorkspaceMode(mode)) return;
    this.audio.enforceShowHardwareGeneratorInterlock();
    this.audio.syncWakeLock();
    this.audio.persistState('push');
  }

  private setLayoutPreset(preset: LayoutPreset): void {
    this.workspace.applyLayoutPreset(preset);
    this.audio.persistState('push');
  }

  private handlePopState(): void {
    const next = parseUrlViewState(window.location.search, this.getUrlViewState());
    const nextMode: WorkspaceMode = next.workspaceMode ?? 'tuning';
    this.workspace.workspaceMode = nextMode;
    this.audio.enforceShowHardwareGeneratorInterlock();
    this.audio.syncWakeLock();
    this.workspace.layoutPreset = next.layoutPreset;
    this.workspace.chartPlotTypes = next.chartPlotTypes;
    const activeId = this.sourceStore.getActiveLiveSourceId();
    const activeSlot = this.audio.engine?.getLiveSlot(activeId);
    if (activeSlot && next.simulatorPreset !== activeSlot.simulatorPreset) {
      this.audio.engine?.setSimulatorPreset(next.simulatorPreset, activeId);
    }
    this.workspace.splWeighting = next.splWeighting;
    this.workspace.splTime = next.splTime;
    this.workspace.notify();
    this.sourceStore.setSelectedSourceId(next.selectedSourceId);
    this.audio.persistState('none');
  }

  private handleKeyDown(e: KeyboardEvent): void {
    dispatchAppKeydown(e, {
      onCaptureTrace: () => {
        this.sourceStore.captureCurrentTrace();
        this.audio.persistState('replace');
      },
      onFindAndApplyDelay: () => this.audio.findAndApplyDelay(),
      onTogglePause: () => {
        void this.audio.togglePause();
      },
      onDisconnectHardware: () => this.audio.disconnectHardware('manual'),
      onAddLiveSource: this.audio.addLiveSlot,
      onAddEqSource: () => {
        if (this.workspace.workspaceMode !== 'tuning') return;
        this.sourceStore.addVirtualEqSource();
        this.audio.persistState('replace');
      },
      onAddUnionSource: () => {
        if (this.workspace.workspaceMode !== 'tuning') return;
        this.sourceStore.addUnionSource();
        this.audio.persistState('replace');
      },
      onResetAveraging: () => this.audio.resetAveraging(undefined, true),
      onSelectLayoutCount: (count) => {
        const isShow = this.workspace.workspaceMode === 'show';
        const nextPreset: LayoutPreset =
          count === 1
            ? 'single'
            : count === 2
              ? isShow
                ? 'show-dual'
                : 'tf-dual'
              : isShow
                ? 'show-triple'
                : 'pa-triple';
        this.setLayoutPreset(nextPreset);
      },
      onOpenHelp: () => {
        this.helpModalOpen = !this.helpModalOpen;
      },
      onEscape: () => {
        if (hasOpenPopover(this.renderRoot)) return;
        if (this.helpModalOpen) {
          this.helpModalOpen = false;
          return;
        }
        if (this.mixerWatch.modalOpen) {
          this.mixerWatch.closeModal();
          return;
        }
        const tuningSidebar = this.renderRoot.querySelector(
          'wsm-tuning-sidebar',
        ) as WsmTuningSidebar | null;
        if (tuningSidebar?.collapseAdvancedIfOpen()) {
          return;
        }
        this.sourceStore.setSelectedSourceId(this.sourceStore.getActiveLiveSourceId());
        this.audio.persistState('replace');
      },
      onUndo: () => {
        if (this.sourceStore.undo()) this.audio.persistState('replace');
      },
      onRedo: () => {
        if (this.sourceStore.redo()) this.audio.persistState('replace');
      },
    });
  }

  private renderStatusBanner() {
    if (this.audio.audioStatusError) {
      return html`
        <div
          class="audio-status-banner error"
          role="alert"
          data-testid="audio-status-banner"
          data-doc-region="status-banner"
        >
          <span>${this.audio.audioStatusError}</span>
          <div class="audio-status-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-primary"
              @click=${() => {
                void this.audio.selectInputSource('hardware', this.audio.selectedDeviceId);
              }}
            >
              Retry Mic
            </button>
            <button type="button" class="sbus-btn" @click=${() => this.audio.dismissAudioError()}>
              Dismiss
            </button>
          </div>
        </div>
      `;
    }

    if (
      this.audio.hardwareStreamDeferred &&
      this.audio.isPaused &&
      this.workspace.audioInputMode === 'hardware'
    ) {
      return html`
        <div
          class="audio-status-banner"
          role="status"
          aria-live="polite"
          data-testid="audio-status-banner"
          data-doc-region="status-banner"
        >
          <span>
            ${
              this.audio.hardwareDisconnectReason === 'manual'
                ? html`Hardware audio capture is disconnected (OS mic released) — tap
                    <strong>Resume Mic</strong> or press <strong>Space</strong> to reconnect.`
                : this.audio.hardwareDisconnectReason === 'auto-idle'
                  ? html`Hardware audio capture was auto-released after
                      ${this.audio.autoReleaseMinutes} min paused — tap
                      <strong>Resume Mic</strong> to reconnect.`
                  : html`Microphone input is paused after launch — tap
                      <strong>Resume Mic</strong> to start live capture.`
            }
          </span>
          <div class="audio-status-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-primary"
              @click=${() => {
                void this.audio.togglePause();
              }}
            >
              ▶ Resume Mic
            </button>
            <button
              type="button"
              class="sbus-btn"
              @click=${() => {
                void this.audio.selectInputSource('simulator', '');
              }}
            >
              Demo Simulator
            </button>
          </div>
        </div>
      `;
    }

    return '';
  }

  render() {
    const allSources = this.sourceStore.getAllSources();
    const chartSources =
      this.workspace.workspaceMode === 'show'
        ? allSources.filter((s) => s.kind !== 'stored' && s.kind !== 'union')
        : allSources;
    const activeEq = this.sourceStore.getActiveEq();
    const activeEqMuted = activeEq ? Boolean(resolveEqDspConfig(activeEq).muted) : false;
    const isMobileShow = this.workspace.workspaceMode === 'show' && this.shellWindow.mediaMatches;
    const extraFeedbackTracks = this.sourceStore.getMixerOnlyFeedbackTracks();
    const switchToTuningForEq = (eqId: string) => {
      this.sourceStore.setSelectedSourceId(eqId);
      this.setWorkspaceMode('tuning');
    };

    return html`
      <wsm-topbar
        .audio=${this.audio}
        .workspace=${this.workspace}
        .sources=${this.sourceStore}
        .isMobileShow=${isMobileShow}
        .wcoVisible=${this.shellWindow.wcoVisible}
        .wcoInsets=${this.shellWindow.wcoInsets}
        .updateReady=${this.shellWindow.swUpdateReady}
        .onWorkspaceModeChange=${(mode: WorkspaceMode) => this.setWorkspaceMode(mode)}
        .onLayoutPresetChange=${(preset: LayoutPreset) => this.setLayoutPreset(preset)}
        .onOpenHelp=${() => {
          this.helpModalOpen = true;
        }}
      ></wsm-topbar>

      ${this.renderStatusBanner()}
      ${
        isMobileShow
          ? html`
              <wsm-mobile-show-deck
                .audio=${this.audio}
                .workspace=${this.workspace}
                .sources=${this.sourceStore}
                .mixerWatch=${this.mixerWatch}
                .onViewEqInTuning=${switchToTuningForEq}
              ></wsm-mobile-show-deck>
            `
          : html`
              <div class="workspace" data-mode=${this.workspace.workspaceMode}>
                <main class="charts-column" data-doc-region="charts-column">
                  ${this.workspace.chartPlotTypes.map(
                    (pt, idx) => html`
                      <wsm-chart-panel
                        data-testid="chart-panel-${idx}"
                        data-doc-region="chart-${idx}"
                        .plotType=${pt}
                        .sources=${chartSources}
                        .extraFeedbackTracks=${extraFeedbackTracks}
                        .eqBands=${activeEq && !activeEqMuted ? activeEq.bands : null}
                        .splAlertThresholds=${this.workspace.splAlertThresholds}
                        @plot-type-change=${(e: CustomEvent<{ plotType: PlotType }>) => {
                          this.workspace.updateChartPlotTypeAt(idx, e.detail.plotType);
                          this.audio.persistState('replace');
                        }}
                        @spl-window-change=${(
                          e: CustomEvent<{ windowSec: SplHistoryWindowSec }>,
                        ) => {
                          this.audio.setSplHistoryWindow(e.detail.windowSec);
                        }}
                        @eq-band-drag=${(
                          e: CustomEvent<{
                            bandIndex: number;
                            frequency: number;
                            gainDb: number;
                            q?: number;
                          }>,
                        ) => {
                          const { bandIndex, frequency, gainDb, q } = e.detail;
                          this.sourceStore.dragActiveEqBand(bandIndex, frequency, gainDb, q);
                        }}
                        @eq-band-drag-end=${() => this.sourceStore.endEqBandDrag()}
                      ></wsm-chart-panel>
                    `,
                  )}
                </main>

                ${
                  this.workspace.workspaceMode === 'show'
                    ? html`
                        <wsm-show-sidebar
                          .audio=${this.audio}
                          .workspace=${this.workspace}
                          .sources=${this.sourceStore}
                          .mixerWatch=${this.mixerWatch}
                          .onViewEqInTuning=${switchToTuningForEq}
                        ></wsm-show-sidebar>
                      `
                    : html`
                        <wsm-tuning-sidebar
                          .audio=${this.audio}
                          .workspace=${this.workspace}
                          .sources=${this.sourceStore}
                          .mixerWatch=${this.mixerWatch}
                        ></wsm-tuning-sidebar>
                      `
                }
              </div>
            `
      }

      <wsm-mixer-watch-modal
        .audio=${this.audio}
        .workspace=${this.workspace}
        .sources=${this.sourceStore}
        .mixerWatch=${this.mixerWatch}
      ></wsm-mixer-watch-modal>

      <sbus-help-modal
        .open=${this.helpModalOpen}
        .updateReady=${this.shellWindow.swUpdateReady}
        appName="WebSoundMeter"
        .appSummary=${WSM_HELP_SUMMARY}
        .resources=${WSM_HELP_RESOURCES}
        .shortcuts=${WSM_HELP_SHORTCUTS}
        .footerNote=${WSM_HELP_FOOTER_NOTE}
        .attribution=${WSM_HELP_ATTRIBUTION}
        .repoUrl=${WSM_GITHUB_REPO_URL}
        dialogTestId="help-modal"
        @apply-app-update=${() => this.shellWindow.applyServiceWorkerUpdate()}
        @close-modal=${() => {
          this.helpModalOpen = false;
        }}
      ></sbus-help-modal>
    `;
  }
}
