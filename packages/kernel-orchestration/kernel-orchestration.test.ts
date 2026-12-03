import { describe, expect, it } from 'vitest';
import {
  ServiceStateMachine,
  ServiceStateMachineState,
  calculateServiceStateMachineTransform01,
  validateServiceStateMachinePayload01,
} from './service-state-machine.js';
import { BootOrchestrator, BootOrchestratorState } from './boot-orchestrator.js';

describe('kernel-orchestration subsystem', () => {
  it('initializes ServiceStateMachine once and enforces ACTIVE state for batch processing', async () => {
    const machine = new ServiceStateMachine({ identifier: 'k-test', bufferCapacity: 4 });
    expect(machine.getState()).toBe(ServiceStateMachineState.IDLE);
    expect(() => machine.processBatch([1, 2])).toThrow('Cannot process in state: IDLE');

    expect(await machine.initialize()).toBe(true);
    expect(await machine.initialize()).toBe(false);
    expect(machine.getState()).toBe(ServiceStateMachineState.ACTIVE);

    const out = machine.processBatch([10, 20, 30]);
    expect(out).toHaveLength(3);
    expect(machine.getTelemetry().totalOperations).toBe(3);
    expect(machine.getTelemetry().successfulOperations).toBe(3);

    machine.terminate();
    expect(machine.getState()).toBe(ServiceStateMachineState.TERMINATED);
  });

  it('computes deterministic digests, transforms, and event isolation in BootOrchestrator', async () => {
    const boot = new BootOrchestrator();
    const received: unknown[] = [];
    boot.on('boot_event', () => {
      throw new Error('broken listener');
    });
    boot.on('boot_event', (evt) => received.push(evt));

    await boot.initialize();
    boot.emitEvent('boot_event', { stage: 'ready' });

    expect(received).toHaveLength(1);
    expect(boot.computeDigest('webos')).toBe(boot.computeDigest('webos'));
    expect(boot.computeDigest('webos')).not.toBe(boot.computeDigest('other'));

    boot.purge();
    expect(boot.getState()).toBe(BootOrchestratorState.IDLE);

    expect(calculateServiceStateMachineTransform01(42, 7, 13)).toBe(
      calculateServiceStateMachineTransform01(42, 7, 13)
    );
    expect(validateServiceStateMachinePayload01({ ok: true })).toBe(true);
    expect(validateServiceStateMachinePayload01({})).toBe(false);
  });
});
