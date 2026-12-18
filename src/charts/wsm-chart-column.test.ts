// Copyright (C) 2026 WebSoundMeter Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SPL_ALERT_THRESHOLDS } from '../dsp/spl-history-types.js';
import { WsmChartColumn } from './wsm-chart-column.js';
import { WsmChartHeader } from './wsm-chart-header.js';

describe('WsmChartColumn, ChartPanelElement & WsmChartHeader', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts the expected wsm-chart-panel stack and propagates chart-plot-type-change with panel index', async () => {
    const col = new WsmChartColumn();
    col.plotTypes = ['magnitude', 'phase'];
    col.splAlertThresholds = DEFAULT_SPL_ALERT_THRESHOLDS;
    document.body.appendChild(col);
    await col.updateComplete;

    const panels = col.shadowRoot!.querySelectorAll('wsm-chart-panel');
    expect(panels).toHaveLength(2);
    expect(panels[0].getAttribute('data-testid')).toBe('chart-panel-0');
    expect(panels[1].getAttribute('data-testid')).toBe('chart-panel-1');

    const events: Array<{ idx: number; plotType: string }> = [];
    col.addEventListener('chart-plot-type-change', (e: Event) => {
      events.push((e as CustomEvent<{ idx: number; plotType: string }>).detail);
    });

    await (panels[1] as { updateComplete: Promise<boolean> }).updateComplete;
    const header = panels[1].shadowRoot!.querySelector('wsm-chart-header') as WsmChartHeader;
    await header.updateComplete;

    const select = header.shadowRoot!.querySelector(
      'select[name="chart-plot-type"]',
    ) as HTMLSelectElement;
    select.value = 'rta';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(events).toEqual([{ idx: 1, plotType: 'rta' }]);
  });

  it('renders SPL trace legend and sets --wsm-spl-legend-color on spl-history header', async () => {
    const header = new WsmChartHeader();
    header.plotType = 'spl-history';
    header.splLegendColor = '#10b981';
    header.hidePlotTypeSelector = true;
    document.body.appendChild(header);
    await header.updateComplete;

    expect(header.style.getPropertyValue('--wsm-spl-legend-color')).toBe('#10b981');
    expect(header.shadowRoot!.querySelector('select[name="chart-plot-type"]')).toBeNull();
    const legend = header.shadowRoot!.querySelector('[data-testid="spl-trace-legend"]');
    expect(legend?.textContent).toContain('LAeq15m');
    expect(legend?.textContent).toContain('Peak (LZpk)');
  });
});
