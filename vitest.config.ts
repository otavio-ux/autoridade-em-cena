import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // Nos testes, os módulos do servidor rodam fora do Next.
      'server-only': fileURLToPath(new URL('./testes/apoio/vazio.ts', import.meta.url)),
    },
  },
  test: {
    include: ['testes/**/*.test.{ts,tsx}'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
