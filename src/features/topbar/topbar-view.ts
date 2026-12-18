// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar toolbar template combining workspace mode, undo/redo, layout, I/O, generator, and SPL.
 */

import type { WcoSafeInsets } from 'stagebus/ui/controllers';
import {
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderRedoIconSvg,
  renderSlidersIconSvg,
  renderUndoIconSvg,
} from 'stagebus/ui/icons';
import {
  type PopoverParentRootLike,
  closePopoverById,
  syncAnchoredPopoverToggle,
} from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import type { LayoutPreset, WorkspaceMode } from '../../domain/workspace/types.js';
import type { GeneratorGroupProps } from './generator-group.js';
import { renderGeneratorGroup } from './generator-group.js';
import type { InputRoutingGroupProps } from './input-routing-group.js';
import { renderInputRoutingGroup } from './input-routing-group.js';
import type { SplMeterGroupProps } from './spl-meter-group.js';
import { renderSplMeterGroup } from './spl-meter-group.js';
import { renderMeterWaveIconSvg, renderWsmAppMarkSvg } from './wsm-icons.js';

/** Combined props and callbacks for rendering the application topbar. */
export interface TopbarViewProps
  extends InputRoutingGroupProps, GeneratorGroupProps, SplMeterGroupProps {
  readonly workspaceMode?: WorkspaceMode;
  readonly layoutPreset: LayoutPreset;
  readonly isMobileShow?: boolean;
  readonly wcoVisible?: boolean;
  readonly wcoInsets?: WcoSafeInsets;
  readonly updateReady?: boolean;
  readonly canUndo?: boolean;
  readonly canRedo?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onWorkspaceModeChange?: (mode: WorkspaceMode) => void;
  readonly onLayoutPresetChange: (preset: LayoutPreset) => void;
  readonly onUndo?: () => void;
  readonly onRedo?: () => void;
  readonly onOpenHelp?: () => void;
}

function layoutPanelCount(preset: LayoutPreset): 1 | 2 | 3 {
  if (preset === 'single') return 1;
  if (preset === 'pa-triple' || preset === 'show-triple') return 3;
  return 2;
}

/** Renders the main application topbar toolbar with mode switch, routing, generator, and SPL. */
export function renderTopbar(props: TopbarViewProps): TemplateResult {
  const mode = props.workspaceMode ?? 'tuning';
  const activeCount = layoutPanelCount(props.layoutPreset);
  const selectCountPreset = (count: 1 | 2 | 3) => {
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
    props.onLayoutPresetChange(next);
  };

  const wcoStyle =
    props.wcoVisible && props.wcoInsets
      ? `--sbus-wco-left:${props.wcoInsets.left}px;--sbus-wco-right:${props.wcoInsets.right}px;--sbus-wco-top:${props.wcoInsets.top}px;--sbus-wco-height:${props.wcoInsets.height}px`
      : '';

  return html`
    <header
      class="sbus-topbar"
      role="toolbar"
      aria-label="WebSoundMeter Workspace Toolbar"
      data-testid="app-topbar"
      data-doc-region="topbar"
      data-wco-visible=${String(Boolean(props.wcoVisible))}
      style=${wcoStyle || nothing}
    >
      <div class="sbus-topbar-track">
        <!-- Zone 1: Brand + Mode Switcher + History -->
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
              @click=${() => props.onWorkspaceModeChange?.('tuning')}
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
              @click=${() => props.onWorkspaceModeChange?.('show')}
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
              aria-disabled=${String(!props.canUndo)}
              title="Undo (Cmd/Ctrl+Z)"
              @click=${() => {
                if (props.canUndo) props.onUndo?.();
              }}
            >
              ${renderUndoIconSvg()}
            </button>
            <button
              type="button"
              class="sbus-seg-btn"
              data-testid="btn-redo"
              aria-label="Redo"
              aria-disabled=${String(!props.canRedo)}
              title="Redo (Cmd/Ctrl+Shift+Z)"
              @click=${() => {
                if (props.canRedo) props.onRedo?.();
              }}
            >
              ${renderRedoIconSvg()}
            </button>
          </div>
        </div>

        <div class="sbus-topbar-spacer" aria-hidden="true"></div>

        <!-- Zone 2: Transport, Audio Input & Reference, Signal Generator & Recessed SPL LCD -->
        <div class="sbus-topbar-zone">
          ${renderInputRoutingGroup(props)}
          ${
            mode === 'show' && props.audioInputMode === 'hardware'
              ? nothing
              : renderGeneratorGroup(props)
          }
          ${props.isMobileShow ? nothing : renderSplMeterGroup(props)}
        </div>

        <div class="sbus-topbar-spacer" aria-hidden="true"></div>

        <!-- Zone 3: Chart Stack Layout & Help -->
        <div class="sbus-topbar-zone">
          ${
            props.isMobileShow
              ? nothing
              : html`
                  <div class="sbus-segmented" role="group" aria-label="Chart Layout">
                    <button
                      type="button"
                      class="sbus-seg-btn sbus-hide-below-narrow"
                      data-testid="btn-layout-1x"
                      aria-pressed=${String(activeCount === 1)}
                      title="Single Chart Layout (1)"
                      @click=${() => selectCountPreset(1)}
                    >
                      1x
                    </button>
                    <button
                      type="button"
                      class="sbus-seg-btn sbus-hide-below-narrow"
                      data-testid="btn-layout-2x"
                      aria-pressed=${String(activeCount === 2)}
                      title="Dual Chart Layout (2)"
                      @click=${() => selectCountPreset(2)}
                    >
                      2x
                    </button>
                    <button
                      type="button"
                      class="sbus-seg-btn sbus-hide-below-narrow"
                      data-testid="btn-layout-3x"
                      aria-pressed=${String(activeCount === 3)}
                      title="Triple Chart Layout (3)"
                      @click=${() => selectCountPreset(3)}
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
                      if (props.popoverRoot) syncAnchoredPopoverToggle(ev, props.popoverRoot);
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
                          .value=${props.layoutPreset}
                          @change=${(e: Event) => {
                            props.onLayoutPresetChange(
                              (e.target as HTMLSelectElement).value as LayoutPreset,
                            );
                            closePopoverById(props.popoverRoot, 'wsm-layout-popover');
                          }}
                        >
                          <optgroup label="Live Show Monitoring">
                            <option
                              value="show-dual"
                              ?selected=${props.layoutPreset === 'show-dual'}
                            >
                              Live Show 2x (RTA + SPL History)
                            </option>
                            <option
                              value="show-triple"
                              ?selected=${props.layoutPreset === 'show-triple'}
                            >
                              Live Show 3x (RTA + Mag + SPL History)
                            </option>
                            <option value="rta-mix" ?selected=${props.layoutPreset === 'rta-mix'}>
                              Live Mixing 2x (RTA + Magnitude)
                            </option>
                          </optgroup>
                          <optgroup label="System Tuning & Alignment">
                            <option
                              value="pa-triple"
                              ?selected=${props.layoutPreset === 'pa-triple'}
                            >
                              PA Alignment 3x (Mag + Phase + Impulse)
                            </option>
                            <option value="tf-dual" ?selected=${props.layoutPreset === 'tf-dual'}>
                              Transfer Function 2x (Mag + Phase)
                            </option>
                            <option value="single" ?selected=${props.layoutPreset === 'single'}>
                              Single Chart 1x
                            </option>
                          </optgroup>
                        </select>
                      </div>
                    </div>
                  </div>
                `
          }

          <button
            type="button"
            class="sbus-tb-pill sbus-tb-icon-btn"
            data-testid="btn-help"
            data-update-ready=${String(Boolean(props.updateReady))}
            aria-label=${
              props.updateReady
                ? 'Help, Keyboard Shortcuts and App Update Ready'
                : 'Help, Keyboard Shortcuts and User Guide'
            }
            title=${
              props.updateReady
                ? 'Update Ready — Open Help, Shortcuts & Apply Update (?)'
                : 'Help, Keyboard Shortcuts, User Guide & Report Issue (?)'
            }
            @click=${() => props.onOpenHelp?.()}
          >
            ${renderHelpQuestionSvg()}
            ${
              props.updateReady
                ? html`<span class="sbus-update-dot" aria-hidden="true"></span>`
                : nothing
            }
          </button>
        </div>
      </div>
    </header>
  `;
}
