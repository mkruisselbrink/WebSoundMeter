// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

/**
 * Dispatcher rendering the appropriate property inspector for the selected source.
 */

import type { PopoverParentRootLike } from 'stagebus/ui/popover';
import { downloadTextFile, slugifyFilename } from 'stagebus/utils';
import { html, type TemplateResult } from 'lit';
import { exportSourceDataToFrd, type SourceData } from '../../../domain/sources/source-data.js';
import type {
  AudioSessionTarget,
  MixerWatchTarget,
  WorkspaceLayoutTarget,
} from '../../../shared-ui/controller-contracts.js';
import { isLiveSourceId, type SourceStore } from '../../../state/source-store.js';
import type { EqInspectorHandlers } from './eq/wsm-eq-inspector.js';
import { renderLiveMeasurementInspector } from './live-measurement-inspector.js';
import { renderStoredInspector } from './stored-source-inspector.js';
import { renderUnionInspector } from './union-source-inspector.js';

/** Input parameters and controllers required to render the active source inspector. */
export interface RenderSourceInspectorParams {
  readonly allSources: readonly SourceData[];
  readonly sources: SourceStore;
  readonly audio: AudioSessionTarget;
  readonly workspace: WorkspaceLayoutTarget;
  readonly mixerWatch: MixerWatchTarget;
  readonly popoverRoot: PopoverParentRootLike;
  readonly showAdvanced: boolean;
  readonly onToggleAdvanced: () => void;
  readonly onAfterAddEqBand?: () => void;
  readonly onFrdExported?: (filename: string) => void;
}

/** Renders the inspector panel matching the currently selected live, stored, EQ, or union source. */
export function renderSourceInspector(params: RenderSourceInspectorParams): TemplateResult {
  const { allSources, sources, audio, workspace, mixerWatch, popoverRoot } = params;
  const selectedId = sources.getSelectedSourceId();
  const activeLiveId = sources.getActiveLiveSourceId();
  const liveSlot = audio.engine!.getLiveSlot(activeLiveId);
  const activeLiveSource = sources.getLiveSource(activeLiveId);
  const canDeleteSlot = (audio.engine?.getLiveSlots().length ?? 1) > 1;

  const liveHandlers = {
    slot: liveSlot,
    delayEstimate: activeLiveSource?.delayEstimate,
    levels: activeLiveSource?.levels,
    splWeighting: workspace.splWeighting,
    popoverRoot,
    audioInputMode: workspace.audioInputMode,
    isHardwareDisconnected: audio.isHardwareDisconnected,
    availableChannels: audio.availableChannels,
    globalReferenceChannel: audio.globalReferenceChannel,
    showAdvanced: params.showAdvanced,
    onToggleAdvanced: params.onToggleAdvanced,
    canDeleteSlot,
    onUpdateSlotMeta: (partial: Parameters<AudioSessionTarget['updateLiveSlotMeta']>[1]) =>
      audio.updateLiveSlotMeta(liveSlot.id, partial),
    onDeleteSlot: () => audio.removeLiveSlot(liveSlot.id),
    onFindAndApplyDelay: () => audio.findAndApplyDelay(liveSlot.id),
    onCaptureTrace: () => {
      sources.captureCurrentTrace();
      audio.persistState('replace');
    },
    savedCalibrations: audio.calibrationMgr.getAll(),
    activeCalibrationId: liveSlot.activeCalibrationId,
    onSelectCalibration: (calId: string | null) => audio.selectCalibration(liveSlot.id, calId),
    onDeleteCalibration: (calId: string) => audio.deleteCalibration(liveSlot.id, calId),
    onResetAveraging: () => audio.resetAveraging(liveSlot.id, true),
    onUpdateConfig: (partial: Parameters<AudioSessionTarget['updateMeasurementConfig']>[0]) =>
      audio.updateMeasurementConfig(partial, liveSlot.id),
    onCalibrationUpload: (e: Event) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) audio.uploadCalibrationFile(liveSlot.id, file);
    },
    mixerWatchEnabled: mixerWatch.config.enabled,
    mixerWatchChannelCount: mixerWatch.enabledChannelCount,
    onOpenMixerWatch: () => mixerWatch.openModal(),
  };

  const exportSourceFrd = (src: SourceData | undefined): void => {
    if (!src) return;
    const frdText = exportSourceDataToFrd(src);
    const filename = `${slugifyFilename(src.name, 'trace')}.frd`;
    downloadTextFile(frdText, filename, 'text/plain;charset=utf-8');
    params.onFrdExported?.(filename);
  };

  if (isLiveSourceId(selectedId)) {
    return renderLiveMeasurementInspector(liveSlot.config, liveHandlers);
  }

  const stored = sources.getStoredSources().find((s) => s.id === selectedId);
  if (stored) {
    return renderStoredInspector(stored, {
      onDelete: (id) => {
        sources.deleteStoredSource(id);
        audio.persistState('replace');
      },
      onUpdateStored: (id, partial) => sources.updateStoredSource(id, partial),
      onExportFrd: (src) => exportSourceFrd(src),
    });
  }

  const eq = sources.getEqSources().find((s) => s.id === selectedId);
  if (eq) {
    const eqHandlers: EqInspectorHandlers = {
      onRename: (eqId, name) => sources.renameEqSource(eqId, name),
      onExportFrd: (eqId) => exportSourceFrd(allSources.find((s) => s.id === eqId)),
      onAutoFlatten: (eqId) => sources.autoFlattenRoomModesWithEq(eqId),
      onTargetSourceChange: (eqId, targetSourceId) =>
        sources.setEqTargetSource(eqId, targetSourceId),
      onUpdateEqBand: (eqId, bandIdx, partial) => sources.updateEqBand(eqId, bandIdx, partial),
      onUpdateEqDsp: (eqId, patch, txKey) => sources.updateEqDsp(eqId, patch, txKey),
      onAfterAddBand: params.onAfterAddEqBand,
      onDelete: (eqId) => {
        sources.deleteEqSource(eqId);
        audio.persistState('replace');
      },
    };
    return html`
      <wsm-eq-inspector
        .eq=${eq}
        .allSources=${allSources}
        .handlers=${eqHandlers}
      ></wsm-eq-inspector>
    `;
  }

  const union = sources.getUnionSources().find((s) => s.id === selectedId);
  if (union) {
    return renderUnionInspector(union, allSources, {
      onUpdateUnion: (unionId, partial) => sources.updateUnionSource(unionId, partial),
      onExportFrd: (unionId) => exportSourceFrd(allSources.find((s) => s.id === unionId)),
      onDelete: (unionId) => {
        sources.deleteUnionSource(unionId);
        audio.persistState('replace');
      },
    });
  }

  return renderLiveMeasurementInspector(liveSlot.config, liveHandlers);
}
