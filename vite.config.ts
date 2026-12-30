import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: {
    port: 5181,
    strictPort: false,
  },
  test: {
    environment: 'node',
  },
});
