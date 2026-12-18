// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Main Application Shell (`<web-sound-meter-app>` Lit 3 Web Component), composing
 * `AudioSessionController`, `MixerWatchController`, `WorkspaceLayoutController`,
 * `SourceStore`, and coarse-grained region custom elements.
 */

import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import { ShellWindowController, StoreSubscriptionController } from 'stagebus/ui/controllers';
import { LazyElementController } from 'stagebus/ui/lazy-load';
import { hasOpenPopover } from 'stagebus/ui/popover';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import '../charts/wsm-chart-column.js';
import type {
  LayoutPreset,
  PlotType,
  UrlViewState,
  WorkspaceMode,
} from '../domain/workspace/types.js';
import type { SplHistoryWindowSec } from '../dsp/spl-history-types.js';
import { resolveEqDspConfig } from '../domain/sources/eq-source.js';
import { SourceStore, type SourceChangeKind } from '../state/source-store.js';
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
import '../features/topbar/wsm-topbar.js';
import { parseUrlViewState, syncBrowserUrlState } from './url-state.js';
import './wsm-audio-status-banner.js';
import '../features/tuning/wsm-tuning-sidebar.js';

/** Lazy chunk keys managed by `<web-sound-meter-app>`. */
export type WsmAppLazyKey =
  | 'wsm-show-sidebar'
  | 'wsm-mobile-show-deck'
  | 'wsm-mixer-watch-modal'
  | 'sbus-help-modal'
  | 'wsm-eq-inspector';

const DEFAULT_APP_LAZY_LOADERS: Readonly<Record<WsmAppLazyKey, () => Promise<unknown>>> = {
  'wsm-show-sidebar': () => import('../features/show/wsm-show-sidebar.js'),
  'wsm-mobile-show-deck': () => import('../features/show/wsm-mobile-show-deck.js'),
  'wsm-mixer-watch-modal': () => import('../features/mixer-watch/wsm-mixer-watch-modal.js'),
  'sbus-help-modal': () => import('stagebus/define/sbus-help-modal'),
  'wsm-eq-inspector': () => import('../features/tuning/inspectors/eq/wsm-eq-inspector.js'),
};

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

  /** Optional loader overrides (for deterministic unit testing of lazy chunk failures/retries). */
  public lazyLoaders: Partial<Readonly<Record<WsmAppLazyKey, () => Promise<unknown>>>> = {};

  private hasCompletedFirstUpdate = false;
  private eqPrefetchScheduled = false;

  private readonly lazy = new LazyElementController<WsmAppLazyKey>(this, {
    loaders: {
      'wsm-show-sidebar': () => this.runLazyLoader('wsm-show-sidebar'),
      'wsm-mobile-show-deck': () => this.runLazyLoader('wsm-mobile-show-deck'),
      'wsm-mixer-watch-modal': () => this.runLazyLoader('wsm-mixer-watch-modal'),
      'sbus-help-modal': () => this.runLazyLoader('sbus-help-modal'),
      'wsm-eq-inspector': () => this.runLazyLoader('wsm-eq-inspector'),
    },
  });

  private readonly shellWindow = new ShellWindowController(this, {
    mediaQuery: '(max-width: 679px)',
    observeWco: observeWindowControlsOverlay,
    observeSwUpdate: observeServiceWorkerUpdate,
    onFlushPersistence: () => this.audio.flushPendingPersistence(),
    onKeyDown: (e) => this.handleKeyDown(e),
    onPopState: () => this.handlePopState(),
  });

  // Subscribe shell to top-level chart/banner slices
  protected readonly audioSub = new StoreSubscriptionController(this, this.audio, {
    select: () => ({
      error: this.audio.audioStatusError,
      deferred: this.audio.hardwareStreamDeferred,
      paused: this.audio.isPaused,
      reason: this.audio.hardwareDisconnectReason,
      autoRelease: this.audio.autoReleaseMinutes,
      hwDisc: this.audio.isHardwareDisconnected,
    }),
  });
  protected readonly workspaceSub = new StoreSubscriptionController(this, this.workspace, {
    select: () => ({
      mode: this.workspace.workspaceMode,
      preset: this.workspace.layoutPreset,
      plots: this.workspace.chartPlotTypes,
      inputMode: this.workspace.audioInputMode,
      thresholds: this.workspace.splAlertThresholds,
    }),
  });
  protected readonly mixerSub = new StoreSubscriptionController(this, this.mixerWatch, {
    select: () => this.mixerWatch.modalOpen,
  });
  protected readonly sourcesSub = new StoreSubscriptionController<unknown, [SourceChangeKind]>(
    this,
    this.sourceStore,
    {
      // Skip 25 Hz 'live' frame ticks in mobile Show mode where <wsm-mobile-show-deck> owns its own chart
      shouldProcess: (kind) =>
        kind !== 'live' ||
        !(this.workspace.workspaceMode === 'show' && this.shellWindow.mediaMatches),
    },
  );

  connectedCallback(): void {
    super.connectedCallback();

    const session = loadWorkspaceSession();
    const searchStr = typeof window !== 'undefined' ? window.location.search : '';
    const initialUrl = this.workspace.hydrateFromSessionAndUrl(session, searchStr);

    this.mixerWatch.hydrate(session.mixerWatch);
    this.sourceStore.selection.select(initialUrl.selectedSourceId);
    this.audio.connect(session, initialUrl.simulatorPreset);
    syncBrowserUrlState(this.getUrlViewState(), 'replace');
  }

  private runLazyLoader(key: WsmAppLazyKey): Promise<unknown> {
    const loader = this.lazyLoaders[key] ?? DEFAULT_APP_LAZY_LOADERS[key];
    return loader();
  }

  protected firstUpdated(): void {
    this.hasCompletedFirstUpdate = true;
    if (typeof window === 'undefined' || !this.isConnected) return;
    const showKey: WsmAppLazyKey = this.shellWindow.mediaMatches
      ? 'wsm-mobile-show-deck'
      : 'wsm-show-sidebar';
    this.lazy.prefetchIdle(showKey, undefined, 2000);
    if (
      this.sourceStore.authored.eq.length > 0 ||
      this.sourceStore.selection.getActiveEq() !== null
    ) {
      this.eqPrefetchScheduled = true;
      this.lazy.prefetchIdle('wsm-eq-inspector', undefined, 2000);
    }
  }

  protected willUpdate(): void {
    if (this.workspace.workspaceMode === 'show') {
      const showKey: WsmAppLazyKey = this.shellWindow.mediaMatches
        ? 'wsm-mobile-show-deck'
        : 'wsm-show-sidebar';
      void this.lazy.ensure(showKey);
    } else if (
      this.hasCompletedFirstUpdate &&
      !this.eqPrefetchScheduled &&
      (this.sourceStore.authored.eq.length > 0 || this.sourceStore.selection.getActiveEq() !== null)
    ) {
      this.eqPrefetchScheduled = true;
      this.lazy.prefetchIdle('wsm-eq-inspector', undefined, 2000);
    }
    if (this.mixerWatch.modalOpen) {
      void this.lazy.ensure('wsm-mixer-watch-modal');
    }
    if (this.helpModalOpen) {
      void this.lazy.ensure('sbus-help-modal');
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.audio.disconnect();
  }

  private getUrlViewState(): UrlViewState {
    const activeSlot = this.audio.getLiveSlot(this.sourceStore.selection.activeLiveId);
    return this.workspace.buildUrlViewState({
      simulatorPreset: activeSlot?.simulatorPreset ?? 'pa-room-modes',
      selectedSourceId: this.sourceStore.selection.selectedId,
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
    const activeId = this.sourceStore.selection.activeLiveId;
    const activeSlot = this.audio.getLiveSlot(activeId);
    if (activeSlot && next.simulatorPreset !== activeSlot.simulatorPreset) {
      this.audio.setSimulatorPreset(next.simulatorPreset, activeId);
    }
    this.workspace.splWeighting = next.splWeighting;
    this.workspace.splTime = next.splTime;
    this.workspace.notify();
    this.sourceStore.selection.select(next.selectedSourceId);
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
        this.sourceStore.authored.addEq();
        this.audio.persistState('replace');
      },
      onAddUnionSource: () => {
        if (this.workspace.workspaceMode !== 'tuning') return;
        this.sourceStore.authored.addUnion();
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
        if (this.workspace.collapseTuningAdvancedIfOpen()) {
          return;
        }
        this.sourceStore.selection.select(this.sourceStore.selection.activeLiveId);
        this.audio.persistState('replace');
      },
      onUndo: () => {
        if (this.sourceStore.authored.undo()) this.audio.persistState('replace');
      },
      onRedo: () => {
        if (this.sourceStore.authored.redo()) this.audio.persistState('replace');
      },
    });
  }

  private renderLazyModalFallback(
    title: string,
    key: WsmAppLazyKey,
    testId: string,
    onClose: () => void,
  ): TemplateResult {
    return html`
      <div class="lazy-modal-fallback">
        <div class="lazy-modal-fallback-header">
          <span>${title}</span>
          <button type="button" class="sbus-btn sbus-btn-xs" @click=${onClose}>Close</button>
        </div>
        ${this.lazy.renderFallback(key, { testId })}
      </div>
    `;
  }

  private renderShowLoadingSkeleton(variant: 'mobile' | 'desktop'): TemplateResult {
    const cls =
      variant === 'mobile' ? 'show-loading-skeleton-mobile' : 'show-loading-skeleton-sidebar';
    return html`
      <div
        class="show-loading-skeleton ${cls}"
        data-testid="show-loading-skeleton"
        role="status"
        aria-live="polite"
        aria-label="Loading Live Show Monitor"
      >
        <div class="skeleton-card">
          <div class="skeleton-line skeleton-line-lg"></div>
          <div class="skeleton-line skeleton-line-sm"></div>
        </div>
        <div class="skeleton-card skeleton-stage">
          <div class="skeleton-line skeleton-line-md"></div>
          <div class="skeleton-line skeleton-line-sm"></div>
        </div>
        ${variant === 'mobile' ? html`<div class="skeleton-tabbar"></div>` : nothing}
      </div>
    `;
  }

  private renderShowSidebarRegion(switchToTuningForEq: (eqId: string) => void): TemplateResult {
    if (this.lazy.hasError('wsm-show-sidebar')) {
      return html`
        <aside class="show-sidebar-fallback">
          ${this.lazy.renderFallback('wsm-show-sidebar', { testId: 'show-load-fallback' })}
        </aside>
      `;
    }
    if (!this.lazy.isReady('wsm-show-sidebar')) {
      return this.renderShowLoadingSkeleton('desktop');
    }
    return html`
      <wsm-show-sidebar
        .audio=${this.audio}
        .workspace=${this.workspace}
        .sources=${this.sourceStore}
        .mixerWatch=${this.mixerWatch}
        .onViewEqInTuning=${switchToTuningForEq}
        @prefetch-mixer-watch=${() => this.lazy.prefetchHover('wsm-mixer-watch-modal')}
      ></wsm-show-sidebar>
    `;
  }

  render() {
    const allSources = this.sourceStore.getAllSources();
    const chartSources =
      this.workspace.workspaceMode === 'show'
        ? allSources.filter((s) => s.kind !== 'stored' && s.kind !== 'union')
        : allSources;
    const activeEq = this.sourceStore.selection.getActiveEq();
    const activeEqMuted = activeEq ? Boolean(resolveEqDspConfig(activeEq).muted) : false;
    const isMobileShow = this.workspace.workspaceMode === 'show' && this.shellWindow.mediaMatches;
    const extraFeedbackTracks = this.sourceStore.live.getMixerOnlyFeedbackTracks();
    const switchToTuningForEq = (eqId: string) => {
      this.sourceStore.selection.select(eqId);
      this.setWorkspaceMode('tuning');
    };
    const prefetchMixerWatch = () => this.lazy.prefetchHover('wsm-mixer-watch-modal');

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
        .onPrefetchHelp=${() => this.lazy.prefetchHover('sbus-help-modal')}
      ></wsm-topbar>

      <wsm-audio-status-banner
        .errorText=${this.audio.audioStatusError}
        .hardwareStandby=${
          this.audio.hardwareStreamDeferred &&
          this.audio.isPaused &&
          this.workspace.audioInputMode === 'hardware'
        }
        .disconnectReason=${this.audio.hardwareDisconnectReason}
        .autoReleaseMinutes=${this.audio.autoReleaseMinutes}
        @retry-mic=${() =>
          void this.audio.selectInputSource('hardware', this.audio.selectedDeviceId)}
        @dismiss-error=${() => this.audio.dismissAudioError()}
        @resume-mic=${() => void this.audio.togglePause()}
        @switch-simulator=${() => void this.audio.selectInputSource('simulator', '')}
      ></wsm-audio-status-banner>
      ${
        isMobileShow
          ? this.lazy.hasError('wsm-mobile-show-deck')
            ? html`
                <div class="show-mobile-fallback">
                  ${this.lazy.renderFallback('wsm-mobile-show-deck', { testId: 'show-load-fallback' })}
                </div>
              `
            : !this.lazy.isReady('wsm-mobile-show-deck')
              ? this.renderShowLoadingSkeleton('mobile')
              : html`
                  <wsm-mobile-show-deck
                    .audio=${this.audio}
                    .workspace=${this.workspace}
                    .sources=${this.sourceStore}
                    .mixerWatch=${this.mixerWatch}
                    .onViewEqInTuning=${switchToTuningForEq}
                    @prefetch-mixer-watch=${prefetchMixerWatch}
                  ></wsm-mobile-show-deck>
                `
          : html`
              <div class="workspace" data-mode=${this.workspace.workspaceMode}>
                <wsm-chart-column
                  class="charts-column"
                  role="main"
                  data-doc-region="charts-column"
                  .plotTypes=${this.workspace.chartPlotTypes}
                  .sources=${chartSources}
                  .extraFeedbackTracks=${extraFeedbackTracks}
                  .eqBands=${activeEq && !activeEqMuted ? activeEq.bands : null}
                  .splAlertThresholds=${this.workspace.splAlertThresholds}
                  @chart-plot-type-change=${(
                    e: CustomEvent<{ idx: number; plotType: PlotType }>,
                  ) => {
                    this.workspace.updateChartPlotTypeAt(e.detail.idx, e.detail.plotType);
                    this.audio.persistState('replace');
                  }}
                  @spl-window-change=${(e: CustomEvent<{ windowSec: SplHistoryWindowSec }>) => {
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
                    this.sourceStore.authored.dragActiveEqBand(bandIndex, frequency, gainDb, q);
                  }}
                  @eq-band-drag-end=${() => this.sourceStore.authored.endEqDrag()}
                ></wsm-chart-column>

                ${
                  this.workspace.workspaceMode === 'show'
                    ? this.renderShowSidebarRegion(switchToTuningForEq)
                    : html`
                        <wsm-tuning-sidebar
                          .audio=${this.audio}
                          .workspace=${this.workspace}
                          .sources=${this.sourceStore}
                          .mixerWatch=${this.mixerWatch}
                          @prefetch-mixer-watch=${prefetchMixerWatch}
                        ></wsm-tuning-sidebar>
                      `
                }
              </div>
            `
      }
      ${
        this.mixerWatch.modalOpen && this.lazy.hasError('wsm-mixer-watch-modal')
          ? this.renderLazyModalFallback(
              'Mixer Input Watch',
              'wsm-mixer-watch-modal',
              'mixer-watch-load-fallback',
              () => this.mixerWatch.closeModal(),
            )
          : html`
              <wsm-mixer-watch-modal
                .audio=${this.audio}
                .workspace=${this.workspace}
                .sources=${this.sourceStore}
                .mixerWatch=${this.mixerWatch}
              ></wsm-mixer-watch-modal>
            `
      }
      ${
        this.helpModalOpen && this.lazy.hasError('sbus-help-modal')
          ? this.renderLazyModalFallback(
              'Help & Shortcuts',
              'sbus-help-modal',
              'help-modal-load-fallback',
              () => {
                this.helpModalOpen = false;
              },
            )
          : html`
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
            `
      }
    `;
  }
}
