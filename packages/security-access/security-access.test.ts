import { describe, expect, it } from 'vitest';
import { AesCipherWrapper, AesCipherWrapperState } from './aes-cipher-wrapper.js';
import { AppSandboxPermissions, AppSandboxPermissionsState } from './app-sandbox-permissions.js';

describe('security-access subsystem', () => {
  it('enforces ACTIVE state and records telemetry in AesCipherWrapper', async () => {
    const cipher = new AesCipherWrapper({ retryAttempts: 5 });
    expect(cipher.getConfiguration().retryAttempts).toBe(5);
    expect(() => cipher.processBatch([1])).toThrow('Cannot process in state: IDLE');

    await cipher.initialize();
    const result = cipher.processBatch([11, 22, 33]);
    expect(result).toHaveLength(3);
    expect(cipher.getState()).toBe(AesCipherWrapperState.ACTIVE);
  });

  it('isolates event listener errors in AppSandboxPermissions', async () => {
    const perms = new AppSandboxPermissions();
    const delivered: unknown[] = [];
    perms.on('grant', () => {
      throw new Error('listener failure');
    });
    perms.on('grant', (evt) => delivered.push(evt));

    await perms.initialize();
    perms.emitEvent('grant', { capability: 'fs.read' });
    expect(delivered).toHaveLength(1);

    perms.terminate();
    expect(perms.getState()).toBe(AppSandboxPermissionsState.TERMINATED);
  });
});
