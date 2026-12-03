import { describe, expect, it } from 'vitest';
import { BaseSystemService, Kernel, type KernelEventType } from './index.js';

class EventBusService extends BaseSystemService {
  public readonly name = 'eventbus';
  public readonly published: string[] = [];

  public publish(topic: string): void {
    if (this.getStatus() !== 'RUNNING') {
      throw new Error('EventBus must be RUNNING to publish');
    }
    this.published.push(topic);
  }
}

class StorageService extends BaseSystemService {
  public readonly name = 'storage';
  public override readonly dependencies = ['eventbus'] as const;
  private readonly store = new Map<string, string>();

  constructor(private readonly bus: EventBusService) {
    super();
  }

  public put(key: string, value: string): void {
    this.store.set(key, value);
    this.bus.publish(`storage:put:${key}`);
  }

  public get(key: string): string | undefined {
    return this.store.get(key);
  }

  protected override async onReset(): Promise<void> {
    this.store.clear();
  }
}

class FileSystemService extends BaseSystemService {
  public readonly name = 'filesystem';
  public override readonly dependencies = ['storage'] as const;
  public override readonly optionalDependencies = ['telemetry'] as const;
  public shouldFailStart = false;

  constructor(private readonly storage: StorageService) {
    super();
  }

  public writeFile(path: string, content: string): void {
    this.storage.put(path, content);
  }

  public readFile(path: string): string | undefined {
    return this.storage.get(path);
  }

  protected override async onStart(): Promise<void> {
    if (this.shouldFailStart) {
      throw new Error('Disk mount failure');
    }
  }
}

describe('Kernel multi-service integration', () => {
  it('orchestrates real interdependent services end-to-end', async () => {
    const bus = new EventBusService();
    const storage = new StorageService(bus);
    const fs = new FileSystemService(storage);
    const kernel = new Kernel();

    const lifecycleEvents: KernelEventType[] = [];
    for (const type of [
      'SYSTEM_INITIALIZING',
      'SYSTEM_INITIALIZED',
      'SYSTEM_STARTING',
      'SYSTEM_STARTED',
      'SYSTEM_STOPPING',
      'SYSTEM_STOPPED',
    ] as const) {
      kernel.addEventListener(type, (ev) => {
        lifecycleEvents.push(ev.type);
      });
    }

    kernel.registerService(fs);
    kernel.registerService(storage);
    kernel.registerService(bus);

    await kernel.start();
    expect(kernel.isRunning()).toBe(true);

    fs.writeFile('/etc/hostname', 'webos-node');
    expect(fs.readFile('/etc/hostname')).toBe('webos-node');
    expect(bus.published).toEqual(['storage:put:/etc/hostname']);

    await kernel.stop();
    expect(kernel.getStatus()).toBe('STOPPED');
    expect(lifecycleEvents).toEqual([
      'SYSTEM_INITIALIZING',
      'SYSTEM_INITIALIZED',
      'SYSTEM_STARTING',
      'SYSTEM_STARTED',
      'SYSTEM_STOPPING',
      'SYSTEM_STOPPED',
    ]);
  });

  it('rolls back running services on startup failure and recovers on restart', async () => {
    const bus = new EventBusService();
    const storage = new StorageService(bus);
    const fs = new FileSystemService(storage);
    fs.shouldFailStart = true;

    const kernel = new Kernel();
    kernel.registerService(bus);
    kernel.registerService(storage);
    kernel.registerService(fs);

    await expect(kernel.start()).rejects.toThrow('Disk mount failure');
    expect(kernel.getStatus()).toBe('FAILED');
    expect(bus.getStatus()).toBe('STOPPED');
    expect(storage.getStatus()).toBe('STOPPED');
    expect(fs.getStatus()).toBe('FAILED');

    // Recover and restart cleanly
    fs.shouldFailStart = false;
    await kernel.restart();
    expect(kernel.isRunning()).toBe(true);
    expect(fs.getStatus()).toBe('RUNNING');

    await kernel.stop();
  });
});
