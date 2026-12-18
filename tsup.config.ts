import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    main: 'electron/main.ts',
    preload: 'electron/preload.ts',
  },
  outDir: 'dist-electron',
  format: ['cjs'],
  platform: 'node',
  target: 'node22',
  clean: true,
  sourcemap: true,
  external: ['electron', 'node:sqlite'],
  esbuildOptions(options) {
    options.external = ['electron', 'node:sqlite', 'node:*'];
  },
  outExtension() {
    return {
      js: '.cjs',
    };
  },
});
