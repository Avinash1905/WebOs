import { describe, expect, it } from 'vitest';
import {
  RoundRobinScheduler,
  RoundRobinSchedulerState,
  calculateRoundRobinSchedulerTransform01,
} from './round-robin-scheduler.js';
import { CpuThrottleEngine, CpuThrottleEngineState } from './cpu-throttle-engine.js';

describe('process-management subsystem', () => {
  it('processes batches and respects bufferCapacity in RoundRobinScheduler', async () => {
    const scheduler = new RoundRobinScheduler({ bufferCapacity: 5 });
    expect(scheduler.getConfiguration().subsystemGroup).toBe('process-management');

    await scheduler.initialize();
    const results = scheduler.processBatch([1, 2, 3, 4, 5, 6]);
    expect(results).toHaveLength(6);
    expect(scheduler.getTelemetry().totalOperations).toBe(6);
    expect(scheduler.getState()).toBe(RoundRobinSchedulerState.ACTIVE);

    scheduler.terminate();
    expect(scheduler.getState()).toBe(RoundRobinSchedulerState.TERMINATED);
  });

  it('transitions through lifecycle and computes deterministic transforms in CpuThrottleEngine', async () => {
    const throttle = new CpuThrottleEngine({ identifier: 'cpu-0' });
    await throttle.initialize();
    expect(throttle.getState()).toBe(CpuThrottleEngineState.ACTIVE);

    throttle.purge();
    expect(throttle.getState()).toBe(CpuThrottleEngineState.IDLE);
    expect(calculateRoundRobinSchedulerTransform01(10, 3, 5)).toBe(
      calculateRoundRobinSchedulerTransform01(10, 3, 5)
    );
  });
});
