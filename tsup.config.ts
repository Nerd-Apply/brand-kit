import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    'book-viewer/index': 'src/book-viewer/index.ts',
    'react/index': 'src/react/index.ts',
  },
  format: ['esm'],
  dts: true,
  sourcemap: true,
  clean: false, // scripts/build-*.mjs write dist/*.css first
  splitting: true,
  target: 'es2020',
  external: ['react', 'react-dom', 'page-flip'],
  /* Both entries touch the DOM; in Next's app router they are client modules. */
  banner: { js: "'use client';" },
  esbuildOptions(o) {
    o.legalComments = 'inline';
  },
});
