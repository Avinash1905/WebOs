import { describe, expect, it } from 'vitest';
import { ControlCenterToggles, ControlCenterTogglesState } from './control-center-toggles.js';
import { DesktopIconGrid, DesktopIconGridState } from './desktop-icon-grid.js';

describe('desktop-shell subsystem', () => {
  it('tracks operations and configuration in ControlCenterToggles', async () => {
    const toggles = new ControlCenterToggles({ maxConcurrency: 8 });
    expect(toggles.getConfiguration().maxConcurrency).toBe(8);

    await toggles.initialize();
    expect(toggles.getState()).toBe(ControlCenterTogglesState.ACTIVE);
    expect(toggles.processBatch([1, 0, 1])).toHaveLength(3);
    expect(toggles.getTelemetry().successfulOperations).toBe(3);
  });

  it('handles event dispatch and termination in DesktopIconGrid', async () => {
    const grid = new DesktopIconGrid();
    const calls: unknown[] = [];
    grid.on('layout', (payload) => calls.push(payload));

    await grid.initialize();
    grid.emitEvent('layout', { columns: 6 });
    expect(calls).toHaveLength(1);

    grid.terminate();
    expect(grid.getState()).toBe(DesktopIconGridState.TERMINATED);
  });
});
