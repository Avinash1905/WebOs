import { describe, expect, it, vi } from 'vitest';
import {
  BaseSystemService,
  InvalidKernelStateError,
  Kernel,
  KernelTimeoutError,
  resolveKernelConfig,
} from './index.js';

class StubService extends BaseSystemService {
  public readonly name: string;
  public override readonly dependencies: readonly string[];
  public readonly events: string[];
  public delayStartMs = 0;

  constructor(name: string, dependencies: readonly string[] = [], events: string[] = []) {
    super();
    this.name = name;
    this.dependencies = dependencies;
    this.events = events;
  }

  protected override async onInitialize(): Promise<void> {
    this.events.push(`${this.name}:init`);
  }

  protected override async onStart(): Promise<void> {
    if (this.delayStartMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayStartMs));
    }
    this.events.push(`${this.name}:start`);
  }

  protected override async onStop(): Promise<void> {
    this.events.push(`${this.name}:stop`);
  }

  protected override async onReset(): Promise<void> {
    this.events.push(`${this.name}:reset`);
  }
}

describe('Kernel unit behaviors', () => {
  it('validates serviceTimeoutMs in resolveKernelConfig', () => {
    expect(() => resolveKernelConfig({ serviceTimeoutMs: -1 })).toThrow(RangeError);
    expect(() => resolveKernelConfig({ serviceTimeoutMs: Number.NaN })).toThrow(RangeError);
    expect(() => resolveKernelConfig({ serviceTimeoutMs: Number.POSITIVE_INFINITY })).toThrow(
      RangeError
    );

    const disabled = resolveKernelConfig({ serviceTimeoutMs: 0 });
    expect(disabled.serviceTimeoutMs).toBe(0);
  });

  it('exposes hasService and getServiceInfos metadata', () => {
    const kernel = new Kernel();
    const svc = new StubService('vfs', ['ipc']);

    expect(kernel.hasService('vfs')).toBe(false);
    kernel.registerService(svc);

    expect(kernel.hasService('vfs')).toBe(true);
    expect(kernel.getServiceInfos()).toEqual([
      {
        name: 'vfs',
        status: 'REGISTERED',
        dependencies: ['ipc'],
        optionalDependencies: [],
      },
    ]);
  });

  it('supports listener unsubscription and isolates listener exceptions', async () => {
    const errorLogger = vi.fn();
    const kernel = new Kernel({ logger: { error: errorLogger } });
    const received: string[] = [];

    const unsubscribe = kernel.addEventListener('SYSTEM_STARTING', (ev) => {
      received.push(ev.type);
    });
    kernel.addEventListener('SYSTEM_STARTED', () => {
      throw new Error('listener boom');
    });

    unsubscribe();
    await kernel.start();

    expect(received).toEqual([]);
    expect(kernel.isRunning()).toBe(true);
    expect(errorLogger).toHaveBeenCalledTimes(1);

    await kernel.stop();
  });

  it('enforces configured timeout when service startup hangs', async () => {
    const kernel = new Kernel({ serviceTimeoutMs: 25 });
    const slow = new StubService('slow');
    slow.delayStartMs = 150;
    kernel.registerService(slow);

    await expect(kernel.start()).rejects.toMatchObject({
      name: 'ServiceStartupError',
      originalError: expect.any(KernelTimeoutError),
    });
    expect(kernel.getStatus()).toBe('FAILED');
  });

  it('restarts services with reset in reverse dependency order', async () => {
    const events: string[] = [];
    const ipc = new StubService('ipc', [], events);
    const vfs = new StubService('vfs', ['ipc'], events);
    const kernel = new Kernel();
    kernel.registerService(ipc);
    kernel.registerService(vfs);

    await kernel.start();
    events.length = 0;

    await kernel.restart();

    expect(kernel.isRunning()).toBe(true);
    expect(events).toEqual([
      'vfs:stop',
      'ipc:stop',
      'vfs:reset',
      'ipc:reset',
      'ipc:start',
      'vfs:start',
    ]);

    await kernel.stop();
  });

  it('rejects restart while Kernel is in a transitional state', async () => {
    const kernel = new Kernel();
    const svc = new StubService('slow');
    svc.delayStartMs = 80;
    kernel.registerService(svc);

    const startPromise = kernel.start();
    // Allow initialize() to complete so state enters STARTING
    await new Promise((resolve) => setTimeout(resolve, 10));

    await expect(kernel.restart()).rejects.toThrowError(InvalidKernelStateError);
    await startPromise;
    await kernel.stop();
  });
});
