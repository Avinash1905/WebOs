import { describe, expect, it } from 'vitest';
import { PathResolverEngine, PathResolverEngineState } from './path-resolver-engine.js';
import { DirectoryTreeIndex, DirectoryTreeIndexState } from './directory-tree-index.js';

describe('virtual-filesystem subsystem', () => {
  it('initializes PathResolverEngine and updates telemetry across batches', async () => {
    const resolver = new PathResolverEngine({ identifier: 'vfs-path' });
    await resolver.initialize();
    expect(resolver.getState()).toBe(PathResolverEngineState.ACTIVE);

    const batch1 = resolver.processBatch([5, 10]);
    const batch2 = resolver.processBatch([15]);
    expect(batch1).toHaveLength(2);
    expect(batch2).toHaveLength(1);
    expect(resolver.getTelemetry().totalOperations).toBe(3);

    resolver.terminate();
    expect(resolver.getState()).toBe(PathResolverEngineState.TERMINATED);
  });

  it('emits isolated events and resets cleanly in DirectoryTreeIndex', async () => {
    const index = new DirectoryTreeIndex();
    const events: unknown[] = [];
    index.on('dir_updated', (e) => events.push(e));

    await index.initialize();
    index.emitEvent('dir_updated', { path: '/usr/bin' });
    expect(events).toHaveLength(1);

    index.purge();
    expect(index.getState()).toBe(DirectoryTreeIndexState.IDLE);
  });
});
