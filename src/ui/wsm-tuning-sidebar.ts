// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-tuning-sidebar>` encapsulating the Tuning mode source list and inspector.
 */

import 'stagebus/define/sbus-entity-tree';
import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { sbusControlsCss, sbusPanelsCss, sbusPopoverCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, css, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  isLiveSourceId,
  type SourceChangeKind,
  type SourceStore,
} from '../sources/source-store.js';
import type { AudioSessionController } from './controllers/audio-session-controller.js';
import type { MixerWatchController } from './controllers/mixer-watch-controller.js';
import { renderSourceInspector } from './inspectors/index.js';
import { renderSidebar } from './sidebar-view.js';
import { wsmShowAndRingLogCss } from './styles/show-cards.css.js';
import type { WorkspaceLayoutController } from './workspace-store.js';

@customElement('wsm-tuning-sidebar')
/** Tuning mode sidebar web component managing source selection and active property inspection. */
export class WsmTuningSidebar extends LitElement {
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

      .sidebar {
        width: 340px;
        flex: 1;
        min-height: 0;
        background: var(--_sbus-bg-header, #0f172a);
        border-left: 1px solid var(--_sbus-border-subtle, #1e293b);
        display: flex;
        flex-direction: column;
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--_sbus-border-strong, #334155) transparent;
        padding: 10px;
      }

      .wsm-tree-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-wrap: wrap;
      }

      @media (max-width: 980px) {
        .sidebar {
          width: 280px;
        }
      }

      .dbfs-meter-strip {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 6px 8px;
        background: var(--_sbus-bg-input);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-md, 4px);
        font-family: var(--_sbus-font-mono, monospace);
        font-size: 10px;
        font-variant-numeric: tabular-nums;
      }

      .dbfs-meter-row {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 58px 34px;
        align-items: center;
        gap: 6px;
      }

      .dbfs-meter-label {
        color: var(--_sbus-text-muted);
        font-weight: 600;
      }

      .dbfs-meter-track {
        position: relative;
        height: 6px;
        background: var(--_sbus-bg-elevated);
        border-radius: 3px;
        overflow: hidden;
      }

      .dbfs-meter-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 0.08s linear;
      }

      .dbfs-meter-peak {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2px;
        background: var(--_sbus-text-primary);
        opacity: 0.85;
      }

      .dbfs-meter-val {
        text-align: right;
        color: var(--_sbus-text-secondary);
      }

      .dbfs-clip-badge {
        text-align: center;
        padding: 0 3px;
        border-radius: 3px;
        font-size: 9px;
        font-weight: 700;
        background: var(--_sbus-bg-elevated);
        color: var(--_sbus-text-muted);
      }

      .dbfs-clip-badge.clip {
        background: rgba(239, 68, 68, 0.25);
        border: 1px solid #ef4444;
        color: #f87171;
      }

      .dbfs-clip-badge.low {
        background: rgba(100, 116, 139, 0.2);
        color: var(--_sbus-text-muted);
      }

      .dbfs-meter-strip.disconnected {
        opacity: 0.55;
      }

      .wsm-eq-muted-badge {
        display: inline-flex;
        align-items: center;
        padding: 1px 5px;
        border-radius: 3px;
        font-size: 9.5px;
        font-weight: 700;
        background: rgba(245, 158, 11, 0.2);
        border: 1px solid #f59e0b;
        color: #fbbf24;
        flex-shrink: 0;
      }

      .wsm-inline-error {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-top: 6px;
        padding: 6px 8px;
        border-radius: var(--_sbus-radius-sm, 4px);
        background: rgba(239, 68, 68, 0.16);
        border: 1px solid #ef4444;
        color: #fecaca;
        font-size: 11px;
        line-height: 1.35;
      }

      input[type='file'] {
        font-size: 11px;
        color: var(--_sbus-text-secondary);
        background: var(--_sbus-bg-input);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-sm, 4px);
        padding: 3px 4px;
      }

      input[type='file']::file-selector-button {
        margin-inline-end: 8px;
        padding: 3px 8px;
        border: 1px solid var(--_sbus-border-strong);
        border-radius: var(--_sbus-radius-sm, 3px);
        background: var(--_sbus-bg-elevated);
        color: var(--_sbus-text-primary);
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }

      input[type='file']::file-selector-button:hover {
        border-color: var(--_sbus-accent-bright);
        color: var(--_sbus-accent-bright);
      }

      .union-source-checklist {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 160px;
        overflow-y: auto;
        padding: 4px 6px;
        background: var(--_sbus-bg-input);
        border: 1px solid var(--_sbus-border-subtle);
        border-radius: var(--_sbus-radius-sm, 3px);
      }

      .union-check-row {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        color: var(--_sbus-text-secondary);
        cursor: pointer;
        min-width: 0;
      }

      .union-check-row input[type='checkbox'] {
        width: auto;
        flex-shrink: 0;
        margin: 0;
      }

      .union-check-row .sbus-swatch {
        flex-shrink: 0;
      }

      .union-check-row .source-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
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

  @state()
  private showAdvanced = false;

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

  /** Collapses Advanced Measurement Settings on Escape; returns `true` if it was open. */
  public collapseAdvancedIfOpen(): boolean {
    if (!this.showAdvanced) return false;
    this.showAdvanced = false;
    return true;
  }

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

  protected willUpdate(): void {
    this.audioSub.setSource(this.audio);
    this.workspaceSub.setSource(this.workspace);
    this.mixerSub.setSource(this.mixerWatch);
    this.sourcesSub.setSource(this.sources);
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.sources || !this.mixerWatch || !this.audio.engine) {
      return nothing;
    }

    const allSources = this.sources.getAllSources();
    const inspectorContent = renderSourceInspector({
      allSources,
      sources: this.sources,
      audio: this.audio,
      workspace: this.workspace,
      mixerWatch: this.mixerWatch,
      popoverRoot: this.renderRoot,
      showAdvanced: this.showAdvanced,
      onToggleAdvanced: () => {
        this.showAdvanced = !this.showAdvanced;
      },
      onAfterAddEqBand: () => {
        void this.updateComplete.then(async () => {
          const editor = this.renderRoot.querySelector('sbus-dsp-chain-editor') as
            (HTMLElement & { updateComplete: Promise<boolean> }) | null;
          if (!editor) return;
          await editor.updateComplete;
          const cards = editor.shadowRoot?.querySelectorAll('[data-testid^="eq-band-"]');
          const last = cards?.[cards.length - 1] as HTMLElement | undefined;
          last?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
        });
      },
      onFrdExported: (filename) => {
        this.showFrdExportNotice(filename);
      },
    });

    return renderSidebar({
      allSources,
      selectedSourceId: this.sources.getSelectedSourceId(),
      inspectorContent,
      feedbackRingLog: this.sources.getFeedbackRingLog(),
      showTuningRingLog: this.mixerWatch.config.enabled,
      frdImportError: this.frdImportError,
      onDismissFrdImportError: () => {
        this.frdImportError = null;
      },
      frdExportNotice: this.frdExportNotice,
      onDismissFrdExportNotice: () => {
        this.frdExportNotice = null;
        if (this.frdExportTimer !== null) {
          window.clearTimeout(this.frdExportTimer);
          this.frdExportTimer = null;
        }
      },
      onApplyFeedbackNotch: (track) => {
        this.sources?.applyFeedbackNotchToEq(track);
        this.audio?.persistState('none');
      },
      onClearFeedbackRingLog: () => {
        this.sources?.clearFeedbackRingLog();
      },
      onAddLiveSource: this.audio.addLiveSlot,
      onAddEqSource: () => {
        this.sources?.addVirtualEqSource();
        this.audio?.persistState('replace');
      },
      onAddUnionSource: () => {
        this.sources?.addUnionSource();
        this.audio?.persistState('replace');
      },
      onImportFrdFile: (file: File) => {
        void file.text().then((text) => {
          try {
            this.sources?.importFrdStoredSource(text, file.name);
            this.frdImportError = null;
            this.audio?.persistState('replace');
          } catch (err) {
            const detail = err instanceof Error ? err.message : 'Invalid frequency-response format';
            this.frdImportError = `Could not import "${file.name}": ${detail}`;
          }
        });
      },
      onSelectSource: (id) => {
        this.sources?.setSelectedSourceId(id);
        this.audio?.persistState('replace');
      },
      onToggleSourceVisibility: (id, vis) => {
        this.audio?.toggleSourceVisibility(id, vis);
      },
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-tuning-sidebar': WsmTuningSidebar;
  }
}
