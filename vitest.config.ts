import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    exclude: [...configDefaults.exclude, '.agents/**', '**/.agents/**'],
    alias: {
      '@site/src': path.resolve(__dirname, './src'),
      '@site': path.resolve(__dirname, '.'),
      '@docusaurus/Translate': path.resolve(__dirname, './src/__mocks__/docusaurus-translate.ts'),
      '@docusaurus/router': path.resolve(__dirname, './src/__mocks__/docusaurus-router.ts'),
      '@docusaurus/useDocusaurusContext': path.resolve(__dirname, './src/__mocks__/docusaurus-context.ts'),
      '@docusaurus/theme-common': path.resolve(__dirname, './src/__mocks__/docusaurus-theme-common.ts'),
      '@docusaurus/Head': path.resolve(__dirname, './src/__mocks__/docusaurus-head.tsx'),
      '@docusaurus/Link': path.resolve(__dirname, './src/__mocks__/docusaurus-link.tsx'),
      '@docusaurus/useBaseUrl': path.resolve(__dirname, './src/__mocks__/docusaurus-use-base-url.ts'),
      '@theme-original/NotFound/Content': path.resolve(__dirname, './src/__mocks__/theme-original-not-found-content.tsx'),
    },
  },
});
