import { defineConfig } from 'vite';
import packageJson from './package.json' with { type: 'json' };

const { version } = packageJson;

export default defineConfig({
  base: './',
  plugins: [{
    name: 'angry-potato-build-version',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: {
          name: 'angry-potato-build',
          content: `v${version.replace(/^(\d+\.\d+)\.0(?=-\d{8}T\d{6}Z$)/, '$1')}`,
          'data-package-version': version,
        },
      }];
    },
  }],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
