import { defineConfig } from 'vitest/config';

// Only the domain and application layers (plus the HTTP adapter with a fake fetch) are unit
// tested, so no React Native runtime is needed.
export default defineConfig({
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
