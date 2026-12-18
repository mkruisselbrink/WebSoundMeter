// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-topbar>` encapsulating the application toolbar and popovers.
 */

import { StoreSubscriptionController, type WcoSafeInsets } from 'stagebus/ui/controllers';
import {
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderRedoIconSvg,
  renderSlidersIconSvg,
  renderUndoIconSvg,
} from 'stagebus/ui/icons';
import { closePopoverById, syncAnchoredPopoverToggle } from 'stagebus/ui/popover';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { LayoutPreset, WorkspaceMode } from '../../domain/workspace/types.js';
import type { InputSourceMode } from '../../dsp/dsp-worker-protocol.js';
import type { GeneratorSignalType } from '../../dsp/signal-generator.js';
import type { MeterIntegrationTime, WeightingCurve } from '../../dsp/weighting-meters.js';
import type {
  GeneratorTarget,
  HardwareRoutingTarget,
  SplSessionTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';

/** Narrow audio contract required by `<wsm-topbar>`. */
export type TopbarAudioTarget = HardwareRoutingTarget & GeneratorTarget & SplSessionTarget;
import type { SourceStore } from '../../state/source-store.js';
import './wsm-generator.js';
import { renderMeterWaveIconSvg, renderWsmAppMarkSvg } from './wsm-icons.js';
import './wsm-input-routing.js';
import './wsm-spl-meter.js';
import { wsmTopbarCss } from './wsm-topbar.css.js';

function layoutPanelCount(preset: LayoutPreset): 1 | 2 | 3 {
  if (preset === 'single') return 1;
  if (preset === 'pa-triple' || preset === 'show-triple') return 3;
  return 2;
}

@customElement('wsm-topbar')
/** Topbar web component subscribed to audio, workspace, and source store state. */
export class WsmTopbar extends LitElement {
  static styles = wsmTopbarCss;

  @property({ attribute: false })
  public audio: TopbarAudioTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: SourceStore | null = null;

  @property({ type: Boolean })
  public isMobileShow = false;

  @property({ type: Boolean })
  public wcoVisible = false;

  @property({ attribute: false })
  public wcoInsets?: WcoSafeInsets;

  @property({ type: Boolean })
  public updateReady = false;

  @property({ attribute: false })
  public onWorkspaceModeChange?: (mode: WorkspaceMode) => void;

  @property({ attribute: false })
  public onLayoutPresetChange?: (preset: LayoutPreset) => void;

  @property({ attribute: false })
  public onOpenHelp?: () => void;

  @property({ attribute: false })
  public onPrefetchHelp?: () => void;

  private readonly audioSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.audio
        ? {
            audioDevices: this.audio.audioDevices,
            selectedDeviceId: this.audio.selectedDeviceId,
            selectedDeviceLabel: this.audio.selectedDeviceLabel,
            availableChannels: this.audio.availableChannels,
            globalReferenceChannel: this.audio.globalReferenceChannel,
            isPaused: this.audio.isPaused,
            isHardwareDisconnected: this.audio.isHardwareDisconnected,
            autoReleaseMinutes: this.audio.autoReleaseMinutes,
            availableOutputChannels: this.audio.availableOutputChannels,
            generatorOutputChannel: this.audio.generatorOutputChannel,
            genConfig: this.audio.genConfig,
          }
        : null,
  });
  private readonly workspaceSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.workspace
        ? {
            workspaceMode: this.workspace.workspaceMode,
            layoutPreset: this.workspace.layoutPreset,
            audioInputMode: this.workspace.audioInputMode,
            splWeighting: this.workspace.splWeighting,
            splTime: this.workspace.splTime,
            splAlertThresholds: this.workspace.splAlertThresholds,
          }
        : null,
  });
  private readonly sourcesSub = new StoreSubscriptionController(this, null, {
    shouldProcess: (kind) => !(this.isMobileShow && kind === 'live'),
    select: () => {
      if (!this.sources) return null;
      const activeLiveId = this.sources.selection.activeLiveId;
      const activeLive = this.sources.live.get(activeLiveId);
      return {
        canUndo: this.sources.authored.canUndo,
        canRedo: this.sources.authored.canRedo,
        activeLiveId,
        activeLevels: activeLive?.levels,
        liveCount: this.sources.live.getAll().length,
        liveRevision: this.isMobileShow ? 0 : this.sources.liveRevision,
      };
    },
  });

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.sourcesSub.setSource(this.sources);
  }

  protected updated(): void {
    if (this.wcoVisible && this.wcoInsets) {
      this.style.setProperty('--sbus-wco-left', `${this.wcoInsets.left}px`);
      this.style.setProperty('--sbus-wco-right', `${this.wcoInsets.right}px`);
      this.style.setProperty('--sbus-wco-top', `${this.wcoInsets.top}px`);
      this.style.setProperty('--sbus-wco-height', `${this.wcoInsets.height}px`);
    } else {
      this.style.removeProperty('--sbus-wco-left');
      this.style.removeProperty('--sbus-wco-right');
      this.style.removeProperty('--sbus-wco-top');
      this.style.removeProperty('--sbus-wco-height');
    }
  }

  private selectCountPreset(count: 1 | 2 | 3, mode: WorkspaceMode): void {
    const isShow = mode === 'show';
    const next: LayoutPreset =
      count === 1
        ? 'single'
        : count === 2
          ? isShow
            ? 'show-dual'
            : 'tf-dual'
          : isShow
            ? 'show-triple'
            : 'pa-triple';
    this.onLayoutPresetChange?.(next);
  }

  private renderLayoutControls(mode: WorkspaceMode, layoutPreset: LayoutPreset): TemplateResult {
    const activeCount = layoutPanelCount(layoutPreset);
    return html`
      <div class="sbus-segmented" role="group" aria-label="Chart Layout">
        <button
          type="button"
          class="sbus-seg-btn sbus-hide-below-narrow"
          data-testid="btn-layout-1x"
          aria-pressed=${String(activeCount === 1)}
          title="Single Chart Layout (1)"
          @click=${() => this.selectCountPreset(1, mode)}
        >
          1x
        </button>
        <button
          type="button"
          class="sbus-seg-btn sbus-hide-below-narrow"
          data-testid="btn-layout-2x"
          aria-pressed=${String(activeCount === 2)}
          title="Dual Chart Layout (2)"
          @click=${() => this.selectCountPreset(2, mode)}
        >
          2x
        </button>
        <button
          type="button"
          class="sbus-seg-btn sbus-hide-below-narrow"
          data-testid="btn-layout-3x"
          aria-pressed=${String(activeCount === 3)}
          title="Triple Chart Layout (3)"
          @click=${() => this.selectCountPreset(3, mode)}
        >
          3x
        </button>
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="btn-layout-popover"
          data-popover-trigger="wsm-layout-popover"
          popovertarget="wsm-layout-popover"
          aria-label="More Chart Layout Presets"
          aria-expanded="false"
          title="More Chart Layout Presets (Show 2x/3x, PA 3x, TF 2x)"
        >
          ${renderChevronDownSvg()}
        </button>
      </div>

      <div
        id="wsm-layout-popover"
        popover="auto"
        class="sbus-popover"
        data-doc-region="layout-popover"
        @toggle=${(ev: Event) => {
          syncAnchoredPopoverToggle(ev, this.renderRoot);
        }}
      >
        <div class="sbus-popover-title">Chart Layout Preset</div>
        <div class="sbus-popover-grid">
          <div class="sbus-popover-row">
            <label for="wsm-select-layout">Active Preset</label>
            <select
              id="wsm-select-layout"
              name="chart-layout"
              aria-label="Chart Layout"
              data-testid="select-layout"
              .value=${layoutPreset}
              @change=${(e: Event) => {
                this.onLayoutPresetChange?.((e.target as HTMLSelectElement).value as LayoutPreset);
                closePopoverById(this.renderRoot, 'wsm-layout-popover');
              }}
            >
              <optgroup label="Live Show Monitoring">
                <option value="show-dual" ?selected=${layoutPreset === 'show-dual'}>
                  Live Show 2x (RTA + SPL History)
                </option>
                <option value="show-triple" ?selected=${layoutPreset === 'show-triple'}>
                  Live Show 3x (RTA + Mag + SPL History)
                </option>
                <option value="rta-mix" ?selected=${layoutPreset === 'rta-mix'}>
                  Live Mixing 2x (RTA + Magnitude)
                </option>
              </optgroup>
              <optgroup label="System Tuning & Alignment">
                <option value="pa-triple" ?selected=${layoutPreset === 'pa-triple'}>
                  PA Alignment 3x (Mag + Phase + Impulse)
                </option>
                <option value="tf-dual" ?selected=${layoutPreset === 'tf-dual'}>
                  Transfer Function 2x (Mag + Phase)
                </option>
                <option value="single" ?selected=${layoutPreset === 'single'}>
                  Single Chart 1x
                </option>
              </optgroup>
            </select>
          </div>
        </div>
      </div>
    `;
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources) return nothing;
    const mode = this.workspace.workspaceMode ?? 'tuning';
    const activeLiveId = this.sources.selection.activeLiveId;
    const activeLiveSource = this.sources.live.get(activeLiveId);
    const audio = this.audio;
    const workspace = this.workspace;
    const sources = this.sources;

    return html`
      <header
        class="sbus-topbar"
        role="toolbar"
        aria-label="WebSoundMeter Workspace Toolbar"
        data-testid="app-topbar"
        data-doc-region="topbar"
        data-wco-visible=${String(this.wcoVisible)}
      >
        <div class="sbus-topbar-track">
          <div class="sbus-topbar-zone">
            <div class="sbus-brand">
              <span class="sbus-brand-mark">${renderWsmAppMarkSvg()}</span>
              <span class="sbus-brand-name">WebSoundMeter</span>
            </div>

            <div class="sbus-segmented" role="group" aria-label="Workspace Mode">
              <button
                type="button"
                class="sbus-seg-btn"
                aria-pressed=${String(mode === 'tuning')}
                data-testid="btn-mode-tuning"
                title="System Tuning & Alignment Mode"
                @click=${() => this.onWorkspaceModeChange?.('tuning')}
              >
                ${renderSlidersIconSvg()}
                <span>Tuning</span>
              </button>
              <button
                type="button"
                class="sbus-seg-btn"
                data-variant="show"
                aria-pressed=${String(mode === 'show')}
                data-testid="btn-mode-show"
                title="Live Show Monitoring Mode (locks out Hardware Generator & expands SPL / Feedback Watch)"
                @click=${() => this.onWorkspaceModeChange?.('show')}
              >
                ${renderMeterWaveIconSvg()}
                <span>Show</span>
              </button>
            </div>

            <div class="sbus-segmented sbus-hide-below-wide" role="group" aria-label="Edit History">
              <button
                type="button"
                class="sbus-seg-btn"
                data-testid="btn-undo"
                aria-label="Undo"
                aria-disabled=${String(!sources.authored.canUndo)}
                title="Undo (Cmd/Ctrl+Z)"
                @click=${() => {
                  if (sources.authored.undo()) audio.persistState('replace');
                }}
              >
                ${renderUndoIconSvg()}
              </button>
              <button
                type="button"
                class="sbus-seg-btn"
                data-testid="btn-redo"
                aria-label="Redo"
                aria-disabled=${String(!sources.authored.canRedo)}
                title="Redo (Cmd/Ctrl+Shift+Z)"
                @click=${() => {
                  if (sources.authored.redo()) audio.persistState('replace');
                }}
              >
                ${renderRedoIconSvg()}
              </button>
            </div>
          </div>

          <div class="sbus-topbar-spacer" aria-hidden="true"></div>

          <div class="sbus-topbar-zone">
            <wsm-input-routing
              .audioInputMode=${workspace.audioInputMode}
              .audioDevices=${audio.audioDevices}
              .selectedDeviceId=${audio.selectedDeviceId}
              .selectedDeviceLabel=${audio.selectedDeviceLabel}
              .availableChannels=${audio.availableChannels}
              .globalReferenceChannel=${audio.globalReferenceChannel}
              .isPaused=${audio.isPaused}
              .isHardwareDisconnected=${audio.isHardwareDisconnected}
              .autoReleaseMinutes=${audio.autoReleaseMinutes}
              @input-source-select=${(
                e: CustomEvent<{ mode: InputSourceMode; deviceId: string }>,
              ) => audio.selectInputSource(e.detail.mode, e.detail.deviceId)}
              @global-ref-change=${(e: CustomEvent<{ refCh: number }>) =>
                audio.setGlobalReferenceChannel(e.detail.refCh)}
              @toggle-pause=${() => {
                void audio.togglePause();
              }}
              @disconnect-hardware=${() => audio.disconnectHardware('manual')}
              @auto-release-change=${(e: CustomEvent<{ minutes: number }>) =>
                audio.setAutoReleaseMinutes(e.detail.minutes)}
            ></wsm-input-routing>

            ${
              mode === 'show' && workspace.audioInputMode === 'hardware'
                ? nothing
                : html`
                    <wsm-generator
                      .audioInputMode=${workspace.audioInputMode}
                      .availableOutputChannels=${audio.availableOutputChannels}
                      .generatorOutputChannel=${audio.generatorOutputChannel}
                      .genConfig=${audio.genConfig}
                      @toggle-generator=${() =>
                        audio.updateGenerator({ enabled: !audio.genConfig.enabled })}
                      @generator-type-change=${(e: CustomEvent<{ type: GeneratorSignalType }>) =>
                        audio.updateGenerator({ type: e.detail.type })}
                      @generator-level-change=${(e: CustomEvent<{ levelDbFs: number }>) =>
                        audio.updateGenerator({ levelDbFs: e.detail.levelDbFs })}
                      @generator-output-change=${(e: CustomEvent<{ outCh: number }>) =>
                        audio.setGeneratorOutputChannel(e.detail.outCh)}
                    ></wsm-generator>
                  `
            }
            ${
              this.isMobileShow
                ? nothing
                : html`
                    <wsm-spl-meter
                      .workspaceMode=${mode}
                      .splWeighting=${workspace.splWeighting}
                      .splTime=${workspace.splTime}
                      .levels=${activeLiveSource?.levels}
                      .allLiveSources=${sources.live.getAll()}
                      .splAlertThresholds=${workspace.splAlertThresholds}
                      .isHardwareDisconnected=${audio.isHardwareDisconnected}
                      @spl-weighting-change=${(e: CustomEvent<{ weighting: WeightingCurve }>) => {
                        workspace.setSplWeighting(e.detail.weighting);
                        audio.persistState('replace');
                      }}
                      @spl-time-change=${(e: CustomEvent<{ time: MeterIntegrationTime }>) => {
                        workspace.setSplTime(e.detail.time);
                        audio.persistState('replace');
                      }}
                    ></wsm-spl-meter>
                  `
            }
          </div>

          <div class="sbus-topbar-spacer" aria-hidden="true"></div>

          <div class="sbus-topbar-zone">
            ${this.isMobileShow ? nothing : this.renderLayoutControls(mode, workspace.layoutPreset)}

            <button
              type="button"
              class="sbus-tb-pill sbus-tb-icon-btn"
              data-testid="btn-help"
              data-update-ready=${String(this.updateReady)}
              aria-label=${
                this.updateReady
                  ? 'Help, Keyboard Shortcuts and App Update Ready'
                  : 'Help, Keyboard Shortcuts and User Guide'
              }
              title=${
                this.updateReady
                  ? 'Update Ready — Open Help, Shortcuts & Apply Update (?)'
                  : 'Help, Keyboard Shortcuts, User Guide & Report Issue (?)'
              }
              @click=${() => this.onOpenHelp?.()}
              @pointerenter=${() => this.onPrefetchHelp?.()}
            >
              ${renderHelpQuestionSvg()}
              ${
                this.updateReady
                  ? html`<span class="sbus-update-dot" aria-hidden="true"></span>`
                  : nothing
              }
            </button>
          </div>
        </div>
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-topbar': WsmTopbar;
  }
}
