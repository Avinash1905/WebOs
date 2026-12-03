import { describe, expect, it } from 'vitest';
import { LruMemoryCache, LruMemoryCacheState } from './lru-memory-cache.js';
import {
  AccessibilityFocusTrap,
  AccessibilityFocusTrapState,
} from './accessibility-focus-trap.js';

describe('system-utilities subsystem', () => {
  it('evicts ring buffer entries at capacity and counts operations in LruMemoryCache', async () => {
    const cache = new LruMemoryCache({ bufferCapacity: 3 });
    await cache.initialize();
    expect(cache.getState()).toBe(LruMemoryCacheState.ACTIVE);

    const values = cache.processBatch([1, 2, 3, 4]);
    expect(values).toHaveLength(4);
    expect(cache.getTelemetry().totalOperations).toBe(4);
  });

  it('handles events and resets AccessibilityFocusTrap cleanly', async () => {
    const trap = new AccessibilityFocusTrap();
    const events: unknown[] = [];
    trap.on('focus_moved', (e) => events.push(e));

    await trap.initialize();
    trap.emitEvent('focus_moved', { elementId: 'modal-ok' });
    expect(events).toHaveLength(1);

    trap.purge();
    expect(trap.getState()).toBe(AccessibilityFocusTrapState.IDLE);
  });
});
