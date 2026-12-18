// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom element `<wsm-mixer-watch-modal>` hosting the Mixer Input Watch dialog.
 */

import 'stagebus/define/sbus-modal';
import { StoreSubscriptionController } from 'stagebus/ui/controllers';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  MAX_MIXER_WATCH_CHANNELS,
  type MixerTapMode,
  type MixerWatchChannelConfig,
  type MixerWatchSensitivityMode,
} from '../../domain/mixer-watch/model.js';
import { findAffinityProfileForDevice } from '../../persistence/mixer-patch-storage.js';
import type {
  MixerWatchAudioTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../shared-ui/controller-contracts.js';
import type { SourceChangeKind, SourceStore } from '../../state/source-store.js';
import './wsm-mixer-channel-grid.js';
import { wsmMixerWatchModalCss } from './wsm-mixer-watch-modal.css.js';
import './wsm-patch-presets.js';

@customElement('wsm-mixer-watch-modal')
/** Modal web component for Mixer Input Watch routing, patch presets, and channel LEDs. */
export class WsmMixerWatchModal extends LitElement {
  static styles = wsmMixerWatchModalCss;

  @property({ attribute: false })
  public audio: MixerWatchAudioTarget | null = null;

  @property({ attribute: false })
  public workspace: WorkspaceLayoutTarget | null = null;

  @property({ attribute: false })
  public sources: SourceStore | null = null;

  @property({ attribute: false })
  public mixerWatch: MixerWatchTarget | null = null;

  private readonly mixerSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.mixerWatch
        ? {
            modalOpen: this.mixerWatch.modalOpen,
            config: this.mixerWatch.config,
            library: this.mixerWatch.library,
            draftPresetName: this.mixerWatch.draftPresetName,
          }
        : null,
  });
  private readonly workspaceSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.workspace && this.mixerWatch?.modalOpen
        ? { audioInputMode: this.workspace.audioInputMode }
        : null,
  });
  private readonly audioSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.audio && this.mixerWatch?.modalOpen
        ? {
            audioDevices: this.audio.audioDevices,
            selectedDeviceId: this.audio.selectedDeviceId,
            selectedDeviceLabel: this.audio.selectedDeviceLabel,
            globalReferenceChannel: this.audio.globalReferenceChannel,
            mixerChannelLevelsDbFs: this.audio.mixerChannelLevelsDbFs,
            mixerWatchAvailableChannels: this.audio.mixerWatchAvailableChannels,
            mixerWatchSampleRate: this.audio.mixerWatchSampleRate,
            mixerWatchStatusNotice: this.audio.mixerWatchStatusNotice,
          }
        : null,
  });
  private readonly sourcesSub = new StoreSubscriptionController<unknown, [SourceChangeKind]>(
    this,
    null,
    {
      // Only refresh live dBFS LEDs at 25 Hz while the modal is actually open!
      shouldProcess: (kind) => Boolean(this.mixerWatch?.modalOpen) && kind === 'live',
      select: () =>
        this.sources && this.mixerWatch?.modalOpen
          ? { liveRevision: this.sources.liveRevision }
          : null,
    },
  );

  protected willUpdate(): void {
    this.mixerSub.setSource(this.mixerWatch);
    this.workspaceSub.setSource(this.workspace);
    this.audioSub.setSource(this.audio);
    this.sourcesSub.setSource(this.sources);
  }

  protected render() {
    if (!this.audio || !this.workspace || !this.mixerWatch) {
      return nothing;
    }

    const audio = this.audio;
    const workspace = this.workspace;
    const mixerWatch = this.mixerWatch;
    const { config, library } = mixerWatch;
    const availableMixerChannels = audio.mixerWatchAvailableChannels;
    const mixerSampleRate = audio.mixerWatchSampleRate;
    const channelLevelsDbFs = audio.mixerChannelLevelsDbFs;
    const statusNotice = audio.mixerWatchStatusNotice;

    const totalRows = Math.max(
      16,
      Math.min(64, Math.max(availableMixerChannels, config.patch.channels.length)),
    );
    const channelByIdx = new Map<number, MixerWatchChannelConfig>();
    for (const ch of config.patch.channels) {
      channelByIdx.set(ch.channelIndex, ch);
    }
    const rows: MixerWatchChannelConfig[] = Array.from({ length: totalRows }, (_, i) => {
      return (
        channelByIdx.get(i) ?? {
          channelIndex: i,
          name: `Ch ${i + 1}`,
          enabled: false,
        }
      );
    });
    const enabledCount = config.patch.channels.filter((c) => c.enabled).length;

    const currentDeviceId =
      config.deviceMode === 'separate-device' ? config.separateDeviceId : audio.selectedDeviceId;
    const currentDeviceLabel =
      config.deviceMode === 'separate-device'
        ? config.separateDeviceLabel
        : audio.selectedDeviceLabel;
    const affinityProfile =
      workspace.audioInputMode === 'hardware'
        ? findAffinityProfileForDevice(library, currentDeviceId, currentDeviceLabel)
        : null;

    const deviceSelectValue =
      config.deviceMode === 'separate-device' && config.separateDeviceId
        ? `sep:${config.separateDeviceId}`
        : 'follow-main';

    const globalRefLabel =
      audio.globalReferenceChannel < 0
        ? 'Internal Gen'
        : `In Ch ${audio.globalReferenceChannel + 1}`;

    return html`
      <sbus-modal
        class="mixer-watch-modal-host"
        .open=${mixerWatch.modalOpen}
        modalTitle="Mixer Input Watch & Patch Presets"
        maxWidth="660px"
        docRegion="mixer-watch-modal"
        dialogTestId="mixer-watch-modal"
        focus-first-field
        @close-modal=${() => mixerWatch.closeModal()}
      >
        <div class="mixer-watch-modal-content">
          <div class="mixer-watch-top-bar">
            <div class="mixer-watch-enable-group">
              <input
                type="checkbox"
                id="wsm-mixer-watch-enabled"
                name="mixer-watch-enabled"
                data-testid="toggle-mixer-watch-enabled"
                .checked=${config.enabled}
                @change=${(e: Event) =>
                  mixerWatch.updateConfig({
                    enabled: (e.target as HTMLInputElement).checked,
                  })}
              />
              <label for="wsm-mixer-watch-enabled">
                <strong>Watch Mixer Inputs for Feedback Culprits</strong>
              </label>
            </div>
            <span class="mixer-watch-status-pill ${config.enabled ? 'active' : ''}">
              ${
                config.enabled
                  ? `Watching ${enabledCount}/${MAX_MIXER_WATCH_CHANNELS} ch · ${(
                      mixerSampleRate / 1000
                    ).toFixed(1)} kHz`
                  : 'Off (Single-Mic Mode)'
              }
            </span>
          </div>

          ${
            statusNotice
              ? html`<div class="mixer-watch-notice" role="status">${statusNotice}</div>`
              : workspace.audioInputMode === 'simulator'
                ? html`
                    <div class="sim-banner">
                      <strong>Demo Stage Simulator Active:</strong> Simulates 4 console inputs
                      (<code>Ch 1 Lead Vox</code> singing with vibrato,
                      <code>Ch 2 Stage Vox 2</code> driving 2.48 kHz feedback,
                      <code>Ch 3 Acoustic Gtr</code> 630 Hz ring + bleed,
                      <code>Ch 4 Spare Mic</code> muted wedge bleed). Switch Sim Rig to
                      <em>6. Live Show Feedback Ring</em> to test culprit attribution!
                    </div>
                  `
                : nothing
          }

          <div class="sbus-xy-grid mixer-watch-xy-grid">
            <div class="sbus-mini-field">
              <label for="wsm-mixer-watch-device">Mixer Audio Interface</label>
              <select
                id="wsm-mixer-watch-device"
                name="mixer-watch-device"
                data-testid="select-mixer-watch-device"
                ?disabled=${workspace.audioInputMode === 'simulator'}
                .value=${deviceSelectValue}
                @change=${(e: Event) => {
                  const val = (e.target as HTMLSelectElement).value;
                  if (val === 'follow-main') {
                    mixerWatch.selectMixerDevice(
                      'follow-main',
                      audio.selectedDeviceId,
                      audio.selectedDeviceLabel,
                    );
                  } else if (val.startsWith('sep:')) {
                    const id = val.slice(4);
                    const dev = audio.audioDevices.find((d) => d.deviceId === id);
                    mixerWatch.selectMixerDevice(
                      'separate-device',
                      id,
                      dev?.label ?? config.separateDeviceLabel,
                    );
                  }
                }}
              >
                <option value="follow-main" ?selected=${deviceSelectValue === 'follow-main'}>
                  Same as Main Input
                  ${audio.selectedDeviceLabel ? `(${audio.selectedDeviceLabel})` : ''}
                </option>
                ${audio.audioDevices
                  .filter((d) => d.deviceId !== audio.selectedDeviceId)
                  .map(
                    (dev) => html`
                      <option
                        value="sep:${dev.deviceId}"
                        ?selected=${deviceSelectValue === `sep:${dev.deviceId}`}
                      >
                        Separate USB Mixer: ${dev.label}
                      </option>
                    `,
                  )}
              </select>
            </div>

            <wsm-patch-presets
              .activeProfileId=${config.activeProfileId}
              .affinityProfileId=${affinityProfile?.id ?? null}
              .library=${library}
              .draftPresetName=${mixerWatch.draftPresetName}
              @select-preset=${(e: CustomEvent<{ profileId: string | null }>) =>
                mixerWatch.selectPreset(
                  e.detail.profileId,
                  audio.getEffectiveMixerDeviceIdentity(),
                )}
              @update-active-preset=${() =>
                mixerWatch.updateActivePreset(audio.getEffectiveMixerDeviceIdentity())}
              @delete-active-preset=${() => mixerWatch.deleteActivePreset()}
              @draft-name-change=${(e: CustomEvent<{ name: string }>) =>
                mixerWatch.setDraftPresetName(e.detail.name)}
              @save-new-preset=${(e: CustomEvent<{ name: string }>) =>
                mixerWatch.saveNewPreset(e.detail.name, audio.getEffectiveMixerDeviceIdentity())}
            ></wsm-patch-presets>

            <div class="sbus-mini-field">
              <label for="wsm-mixer-tap-mode">Console USB Tap Point</label>
              <select
                id="wsm-mixer-tap-mode"
                name="mixer-tap-mode"
                data-testid="select-mixer-tap-mode"
                .value=${config.patch.tapMode}
                @change=${(e: Event) =>
                  mixerWatch.updatePatch({
                    tapMode: (e.target as HTMLSelectElement).value as MixerTapMode,
                  })}
              >
                <option value="pre-fader">Pre-Fader Direct Outs (Default)</option>
                <option value="post-fader">Post-Fader / Post-Mute Outs</option>
              </select>
            </div>

            <div class="sbus-mini-field">
              <label for="wsm-mixer-bus-ch">Console Mix / Wedge Bus Ref</label>
              <select
                id="wsm-mixer-bus-ch"
                name="mixer-bus-channel"
                data-testid="select-mixer-bus-channel"
                .value=${String(config.patch.mixBusChannel)}
                @change=${(e: Event) =>
                  mixerWatch.updatePatch({
                    mixBusChannel: Number((e.target as HTMLSelectElement).value),
                  })}
              >
                ${
                  config.deviceMode === 'follow-main'
                    ? html`
                        <option value="-2" ?selected=${config.patch.mixBusChannel === -2}>
                          Follow Global Ref (${globalRefLabel})
                        </option>
                      `
                    : nothing
                }
                <option value="-1" ?selected=${config.patch.mixBusChannel === -1}>
                  None (Direct Outs Only)
                </option>
                ${rows.map(
                  (r) => html`
                    <option
                      value=${String(r.channelIndex)}
                      ?selected=${config.patch.mixBusChannel === r.channelIndex}
                    >
                      Mixer Ch ${r.channelIndex + 1} (${r.name})
                    </option>
                  `,
                )}
              </select>
            </div>

            <div class="sbus-mini-field full-width">
              <label for="wsm-mixer-sensitivity">Stage Input Watch Sensitivity</label>
              <select
                id="wsm-mixer-sensitivity"
                name="mixer-watch-sensitivity"
                .value=${config.sensitivity}
                @change=${(e: Event) =>
                  mixerWatch.updateConfig({
                    sensitivity: (e.target as HTMLSelectElement).value as MixerWatchSensitivityMode,
                  })}
              >
                <option value="foh-normal">
                  FOH Concert Strict (Rejects vibrato vocals &amp; music)
                </option>
                <option value="monitor-sensitive">
                  Soundcheck / Wedge Ring-Out (Catches early overhang rings)
                </option>
              </select>
            </div>
          </div>

          <wsm-mixer-channel-grid
            .rows=${rows}
            .enabledCount=${enabledCount}
            .channelLevelsDbFs=${channelLevelsDbFs}
            @update-channels=${(e: CustomEvent<{ channels: readonly MixerWatchChannelConfig[] }>) =>
              mixerWatch.updatePatch({ channels: e.detail.channels })}
          ></wsm-mixer-channel-grid>

          <div class="mixer-modal-footer">
            <span class="label-muted"
              >Showing ${rows.length} interface channels (up to ${MAX_MIXER_WATCH_CHANNELS}
              watched)</span
            >
            <button
              type="button"
              class="sbus-btn sbus-btn-primary"
              data-testid="btn-mixer-watch-done"
              @click=${() => mixerWatch.closeModal()}
            >
              Done
            </button>
          </div>
        </div>
      </sbus-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wsm-mixer-watch-modal': WsmMixerWatchModal;
  }
}
