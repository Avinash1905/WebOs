import { describe, expect, it } from 'vitest';
import {
  TokenBucketRateLimiter,
  TokenBucketRateLimiterState,
} from './token-bucket-rate-limiter.js';
import {
  BinaryPacketSerializer,
  BinaryPacketSerializerState,
} from './binary-packet-serializer.js';

describe('network-services subsystem', () => {
  it('initializes TokenBucketRateLimiter and computes deterministic digests', async () => {
    const limiter = new TokenBucketRateLimiter({ bufferCapacity: 16 });
    expect(await limiter.initialize()).toBe(true);
    expect(limiter.getState()).toBe(TokenBucketRateLimiterState.ACTIVE);

    const out = limiter.processBatch([10, 20]);
    expect(out).toHaveLength(2);
    expect(limiter.computeDigest('packet-1')).toBe(limiter.computeDigest('packet-1'));
  });

  it('purges and terminates BinaryPacketSerializer cleanly', async () => {
    const serializer = new BinaryPacketSerializer();
    await serializer.initialize();
    serializer.purge();
    expect(serializer.getState()).toBe(BinaryPacketSerializerState.IDLE);

    await serializer.initialize();
    serializer.terminate();
    expect(serializer.getState()).toBe(BinaryPacketSerializerState.TERMINATED);
  });
});
