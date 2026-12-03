import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'core/**/*.test.ts',
      'packages/**/*.test.ts',
      'tests/**/*.test.ts',
    ],
    exclude: [
      'node_modules/**',
      'dist/**',
      'fixtures/**',
      'shopsphere_work/**',
    ],
  },
});
