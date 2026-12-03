import { describe, expect, it } from 'vitest';
import { DragSnapCalculator, DragSnapCalculatorState } from './drag-snap-calculator.js';
import { BackdropShaderFilter, BackdropShaderFilterState } from './backdrop-shader-filter.js';

describe('window-compositor subsystem', () => {
  it('runs batch computation and guards invalid state in DragSnapCalculator', async () => {
    const snap = new DragSnapCalculator({ identifier: 'snap-calc' });
    expect(() => snap.processBatch([1])).toThrow('Cannot process in state: IDLE');

    await snap.initialize();
    const res = snap.processBatch([100, 200, 300]);
    expect(res).toHaveLength(3);
    expect(snap.getState()).toBe(DragSnapCalculatorState.ACTIVE);
  });

  it('computes deterministic digests and purges BackdropShaderFilter', async () => {
    const shader = new BackdropShaderFilter();
    await shader.initialize();
    expect(shader.computeDigest('blur(12px)')).toBe(shader.computeDigest('blur(12px)'));

    shader.purge();
    expect(shader.getState()).toBe(BackdropShaderFilterState.IDLE);
  });
});
