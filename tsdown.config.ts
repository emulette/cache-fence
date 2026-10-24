import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  // TypeScript 7 drops the classic compiler API; Oxc emits declarations for isolatedDeclarations-compatible code.
  dts: { generator: 'oxc' },
  sourcemap: true,
  clean: true,
  target: 'node22',
});
