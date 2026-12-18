// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-topbar>` encapsulating the application toolbar and popovers.
 */

import { StoreSubscriptionController, type WcoSafeInsets } from 'stagebus/ui/controllers';
import { sbusControlsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { LitElement, css, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { LayoutPreset, WorkspaceMode } from '../../domain/workspace/types.js';
import type { GeneratorSignalType } from '../../dsp/signal-generator.js';
import type { SourceStore } from '../../sources/source-store.js';
import type { AudioSessionController } from '../controllers/audio-session-controller.js';
import type { WorkspaceLayoutController } from '../workspace-store.js';
import { renderTopbar } from './topbar-view.js';

@customElement('wsm-topbar')
/** Topbar web component subscribed to audio, workspace, and source store state. */
export class WsmTopbar extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusTopbarCss,
    css`
      :host {
        display: block;
        width: 100%;
        flex-shrink: 0;
        box-sizing: border-box;
      }

      * {
        box-sizing: border-box;
      }

      .wsm-pause-pill {
        inline-size: 66px;
      }

      .wsm-pause-pill[aria-pressed='true'] {
        inline-size: auto;
        min-inline-size: 74px;
        padding-inline: 8px;
      }

      .wsm-pause-pill.sbus-tb-paused,
      .wsm-transport-split > .wsm-pause-pill.sbus-tb-paused[aria-pressed='true'] {
        background: rgba(245, 158, 11, 0.22);
        border-color: #f59e0b;
        color: #fbbf24;
      }

      .wsm-stop-btn {
        padding: 0 6px;
        min-inline-size: 26px;
      }

      .wsm-popover-full-btn {
        inline-size: 100%;
        justify-content: center;
        margin-top: 2px;
      }

      .wsm-io-pill {
        flex: 0 1 auto;
        min-inline-size: 68px;
        max-inline-size: 300px;
        overflow: hidden;
      }

      .wsm-io-pill > svg {
        flex-shrink: 0;
      }

      .wsm-io-pill .sbus-pill-val {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .wsm-io-ref-tag {
        flex-shrink: 0;
        white-space: nowrap;
        color: var(--_sbus-text-secondary);
        font-size: 11px;
      }

      .wsm-gen-toggle-btn {
        inline-size: 68px;
      }

      .spl-show-inline {
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }

      .sbus-lcd.disconnected {
        opacity: 0.55;
      }

      .sbus-lcd.disconnected .sbus-lcd-primary {
        color: var(--_sbus-text-muted);
      }

      @container topbar (max-width: 1579px) {
        .wsm-io-pill {
          max-inline-size: 196px;
        }
      }

      @container topbar (max-width: 1379px) {
        .wsm-io-pill {
          max-inline-size: 172px;
        }
      }

      @container topbar (max-width: 1219px) {
        .wsm-pause-pill:not([aria-pressed='true']) {
          inline-size: 30px;
        }
        .wsm-io-pill {
          max-inline-size: 140px;
        }
      }

      @container topbar (max-width: 1019px) {
        .wsm-io-pill {
          max-inline-size: 112px;
        }
        .wsm-transport-split + .wsm-io-pill {
          max-inline-size: 98px;
        }
        .wsm-stop-btn {
          padding: 0 5px;
          min-inline-size: 24px;
        }
        .wsm-gen-toggle-btn {
          inline-size: 52px;
        }
        .spl-show-inline {
          gap: 4px;
        }
      }

      @container topbar (max-width: 779px) {
        .wsm-io-pill > svg:first-child {
          display: none;
        }
        .wsm-io-pill {
          max-inline-size: 104px;
        }
        .wsm-transport-split + .wsm-io-pill {
          max-inline-size: 86px;
        }
      }

      @container topbar (max-width: 739px) {
        .wsm-pause-pill[aria-pressed='true'] {
          min-inline-size: 30px;
          padding-inline: 6px;
        }
        .wsm-gen-toggle-btn {
          inline-size: 28px;
          padding-inline: 5px;
        }
        .wsm-pause-pill .sbus-hide-below-narrow,
        .wsm-gen-toggle-btn .sbus-hide-below-narrow {
          display: none;
        }
      }

      @media (pointer: coarse) {
        .wsm-pause-pill {
          inline-size: 70px;
        }

        @container topbar (max-width: 1219px) {
          .wsm-pause-pill:not([aria-pressed='true']) {
            inline-size: 34px;
          }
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

  private readonly audioSub = new StoreSubscriptionController(this, null);
  private readonly workspaceSub = new StoreSubscriptionController(this, null);
  private readonly sourcesSub = new StoreSubscriptionController(this, null);

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.sourcesSub.setSource(this.sources);
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources) return nothing;
    const activeLiveId = this.sources.getActiveLiveSourceId();
    const activeLiveSource = this.sources.getLiveSource(activeLiveId);

    return renderTopbar({
      workspaceMode: this.workspace.workspaceMode,
      layoutPreset: this.workspace.layoutPreset,
      isMobileShow: this.isMobileShow,
      wcoVisible: this.wcoVisible,
      wcoInsets: this.wcoInsets,
      updateReady: this.updateReady,
      canUndo: this.sources.canUndo,
      canRedo: this.sources.canRedo,
      popoverRoot: this.renderRoot,
      audioInputMode: this.workspace.audioInputMode,
      audioDevices: this.audio.audioDevices,
      selectedDeviceId: this.audio.selectedDeviceId,
      selectedDeviceLabel: this.audio.selectedDeviceLabel,
      availableChannels: this.audio.availableChannels,
      availableOutputChannels: this.audio.availableOutputChannels,
      globalReferenceChannel: this.audio.globalReferenceChannel,
      generatorOutputChannel: this.audio.generatorOutputChannel,
      genConfig: this.audio.genConfig,
      isPaused: this.audio.isPaused,
      isHardwareDisconnected: this.audio.isHardwareDisconnected,
      autoReleaseMinutes: this.audio.autoReleaseMinutes,
      splWeighting: this.workspace.splWeighting,
      splTime: this.workspace.splTime,
      levels: activeLiveSource?.levels,
      allLiveSources: this.sources.getLiveSources(),
      splAlertThresholds: this.workspace.splAlertThresholds,
      onWorkspaceModeChange: (mode) => this.onWorkspaceModeChange?.(mode),
      onLayoutPresetChange: (preset) => this.onLayoutPresetChange?.(preset),
      onUndo: () => {
        if (this.sources?.undo()) this.audio?.persistState('replace');
      },
      onRedo: () => {
        if (this.sources?.redo()) this.audio?.persistState('replace');
      },
      onInputSourceSelect: this.audio.selectInputSource,
      onGlobalReferenceChannelChange: (refCh) => this.audio?.setGlobalReferenceChannel(refCh),
      onGeneratorOutputChannelChange: (outCh) => this.audio?.setGeneratorOutputChannel(outCh),
      onToggleGenerator: () =>
        this.audio?.updateGenerator({ enabled: !this.audio.genConfig.enabled }),
      onGeneratorTypeChange: (type: GeneratorSignalType) => this.audio?.updateGenerator({ type }),
      onGeneratorLevelChange: (levelDbFs: number) => this.audio?.updateGenerator({ levelDbFs }),
      onTogglePause: () => {
        void this.audio?.togglePause();
      },
      onDisconnectHardware: () => this.audio?.disconnectHardware('manual'),
      onAutoReleaseMinutesChange: (mins) => this.audio?.setAutoReleaseMinutes(mins),
      onSplWeightingChange: (curve) => {
        this.workspace?.setSplWeighting(curve);
        this.audio?.persistState('replace');
      },
      onSplTimeChange: (time) => {
        this.workspace?.setSplTime(time);
        this.audio?.persistState('replace');
      },
      onOpenHelp: () => this.onOpenHelp?.(),
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-topbar': WsmTopbar;
  }
}
