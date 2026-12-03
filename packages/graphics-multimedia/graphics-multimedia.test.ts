import { describe, expect, it } from 'vitest';
import {
  AudioMixerFilterChain,
  AudioMixerFilterChainState,
} from './audio-mixer-filter-chain.js';
import {
  CanvasRenderingContext,
  CanvasRenderingContextState,
} from './canvas-rendering-context.js';

describe('graphics-multimedia subsystem', () => {
  it('runs AudioMixerFilterChain batch pipeline and records operation counts', async () => {
    const mixer = new AudioMixerFilterChain({ identifier: 'audio-0' });
    await mixer.initialize();
    expect(mixer.getState()).toBe(AudioMixerFilterChainState.ACTIVE);

    const frames = mixer.processBatch([440, 880]);
    expect(frames).toHaveLength(2);
    expect(mixer.getTelemetry().totalOperations).toBe(2);
  });

  it('tracks lifecycle transitions in CanvasRenderingContext', async () => {
    const ctx = new CanvasRenderingContext();
    await ctx.initialize();
    expect(ctx.getState()).toBe(CanvasRenderingContextState.ACTIVE);

    ctx.terminate();
    expect(ctx.getState()).toBe(CanvasRenderingContextState.TERMINATED);
  });
});
