// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { WorkspaceLayoutController } from './workspace-layout-controller.js';

describe('WorkspaceLayoutController', () => {
  it('switches workspace modes while preserving independent tuning and show layout presets', () => {
    const ctrl = new WorkspaceLayoutController();
    expect(ctrl.workspaceMode).toBe('tuning');
    expect(ctrl.layoutPreset).toBe('pa-triple');

    ctrl.applyLayoutPreset('tf-dual');
    expect(ctrl.chartPlotTypes).toEqual(['magnitude', 'phase']);

    expect(ctrl.switchWorkspaceMode('show')).toBe(true);
    expect(ctrl.layoutPreset).toBe('show-dual');
    expect(ctrl.chartPlotTypes).toEqual(['rta', 'spl-history']);

    ctrl.updateChartPlotTypeAt(0, 'magnitude');
    expect(ctrl.showChartPlotTypes).toEqual(['magnitude', 'spl-history']);

    expect(ctrl.switchWorkspaceMode('tuning')).toBe(true);
    expect(ctrl.layoutPreset).toBe('tf-dual');
    expect(ctrl.chartPlotTypes).toEqual(['magnitude', 'phase']);
  });

  it('tracks tuning advanced settings accordion state for Escape key collapse', () => {
    const ctrl = new WorkspaceLayoutController();
    expect(ctrl.collapseTuningAdvancedIfOpen()).toBe(false);

    ctrl.setTuningAdvancedOpen(true);
    expect(ctrl.tuningAdvancedOpen).toBe(true);
    expect(ctrl.collapseTuningAdvancedIfOpen()).toBe(true);
    expect(ctrl.tuningAdvancedOpen).toBe(false);
  });

  it('updates SPL weighting, integration time, and compliance thresholds with notifications', () => {
    const ctrl = new WorkspaceLayoutController();
    let notifications = 0;
    const unsub = ctrl.subscribe(() => {
      notifications++;
    });

    ctrl.setSplWeighting('C');
    ctrl.setSplWeighting('C'); // no-op when unchanged
    ctrl.setSplTime('Slow');
    ctrl.updateSplThresholds({ warningDb: 96, limitDb: 100 });

    expect(ctrl.splWeighting).toBe('C');
    expect(ctrl.splTime).toBe('Slow');
    expect(ctrl.splAlertThresholds.warningDb).toBe(96);
    expect(ctrl.splAlertThresholds.limitDb).toBe(100);
    expect(notifications).toBe(3);
    unsub();
  });
});
