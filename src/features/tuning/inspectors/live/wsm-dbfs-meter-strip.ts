// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-dbfs-meter-strip>` displaying real-time preamp headroom
 * RMS + peak meters for Measurement (M) and Reference (R) inputs.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import type { BroadbandLevelsSnapshot } from '../../../../dsp/weighting-meters.js';
import { wsmInspectorCss } from '../wsm-inspector.css.js';

@customElement('wsm-dbfs-meter-strip')
/** Dual-channel RMS/peak preamp headroom meter strip inside `<wsm-live-inspector>`. */
export class WsmDbfsMeterStrip extends LitElement {
  static styles = wsmInspectorCss;

  @property({ attribute: false })
  public levels?: BroadbandLevelsSnapshot;

  @property({ type: Number })
  public gainDb = 0;

  @property({ type: Boolean })
  public isHardwareDisconnected = false;

  private renderRow(
    label: string,
    rmsDbFs: number | undefined,
    peakDbFs: number | undefined,
    testIdPrefix: string,
  ): TemplateResult {
    const disconnected = this.isHardwareDisconnected;
    const rms = !disconnected && rmsDbFs !== undefined && Number.isFinite(rmsDbFs) ? rmsDbFs : -140;
    const peak =
      !disconnected && peakDbFs !== undefined && Number.isFinite(peakDbFs) ? peakDbFs : -140;
    const toPct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
    const rmsPct = disconnected ? 0 : toPct(rms);
    const peakPct = disconnected ? 0 : toPct(peak);
    const isClip = !disconnected && peak >= -0.5;
    const isLow = !disconnected && !isClip && rms < -48;
    const fillColor = isClip
      ? '#ef4444'
      : rms >= -3
        ? '#ef4444'
        : rms >= -12
          ? '#f59e0b'
          : isLow
            ? '#64748b'
            : '#10b981';
    const displayVal = !disconnected && rms > -99 ? `${rms.toFixed(1)} dB` : '— dB';
    const badgeText = disconnected ? 'OFF' : isClip ? 'CLIP' : isLow ? 'LOW' : 'OK';
    const badgeClass = isClip ? 'clip' : disconnected || isLow ? 'low' : '';

    return html`
      <div class="dbfs-meter-row" data-testid="${testIdPrefix}-row">
        <span class="dbfs-meter-label">${label}</span>
        <div class="dbfs-meter-track">
          <div
            class="dbfs-meter-fill"
            style=${styleMap({ width: `${rmsPct.toFixed(1)}%`, backgroundColor: fillColor })}
          ></div>
          ${
            !disconnected && peak > -60
              ? html`<div
                  class="dbfs-meter-peak"
                  style=${styleMap({ left: `calc(${peakPct.toFixed(1)}% - 1px)` })}
                ></div>`
              : nothing
          }
        </div>
        <span class="dbfs-meter-val" data-testid="${testIdPrefix}-rms">${displayVal}</span>
        <span class="dbfs-clip-badge ${badgeClass}" data-testid="${testIdPrefix}-clip">
          ${badgeText}
        </span>
      </div>
    `;
  }

  protected render(): TemplateResult {
    const levels = this.levels;
    const measRms =
      levels?.inputRmsDbFs ??
      (levels ? levels.levelsDb.Z.Fast - levels.splOffsetDb - this.gainDb : undefined);
    const measPeak =
      levels?.inputPeakDbFs ??
      (levels ? levels.peaksDb.Z - levels.splOffsetDb - this.gainDb : undefined);

    return html`
      <div
        class="dbfs-meter-strip ${this.isHardwareDisconnected ? 'disconnected' : ''}"
        data-testid="input-dbfs-meter-strip"
      >
        ${this.renderRow('Meas M', measRms, measPeak, 'meter-meas-in')}
        ${this.renderRow('Ref R', levels?.referenceRmsDb, levels?.referencePeakDb, 'meter-ref-in')}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-dbfs-meter-strip': WsmDbfsMeterStrip;
  }
}
