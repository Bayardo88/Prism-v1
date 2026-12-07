import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
const dirname = path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Generated glyph wrappers, tests, stories and barrels carry no logic of their own.
      exclude: ['src/**/*.{test,stories}.{ts,tsx}', 'src/test/**', 'src/**/index.ts', 'src/components/icon/material.tsx', 'src/tokens/generated.ts', 'src/**/*.d.ts'],
      // Ratchet: raise these when coverage rises, never lower them.
      thresholds: { statements: 95, branches: 90, functions: 97, lines: 98 },
    },
    projects: [
      {
        // The backend (apps/backend): the engine, services and API handler. `npm run test:backend`.
        resolve: {
          alias: [{ find: /^(?:\.\.\/)+core\/build\/index\.js$/, replacement: path.join(dirname, 'apps/core/src/index.ts') }],
        },
        test: {
          name: 'backend',
          environment: 'node',
          include: ['apps/backend/src/**/*.test.ts'],
        },
      },
      {
        // The shared business rules (apps/core): pure model, access, errors, jobs, Value envelope.
        // `npm run test:core`.
        test: {
          name: 'core',
          environment: 'node',
          include: ['apps/core/src/**/*.test.ts'],
        },
      },
      {
        // The product prototype's domain layer (apps/product/src/domain): pure model,
        // validation and display rules. `npm run test:product`.
        // Product code imports the shared rules from `apps/core/build` (the browser loads that file);
        // under test, point that specifier at the source so no build is needed.
        resolve: {
          alias: [{ find: /^(?:\.\.\/)+core\/build\/index\.js$/, replacement: path.join(dirname, 'apps/core/src/index.ts') }],
        },
        test: {
          name: 'product',
          environment: 'node',
          include: ['apps/product/src/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/**/*.test.{ts,tsx}'],
          css: false,
          testTimeout: 15000,
        },
      },
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(dirname, '.storybook'),
          }),
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium',
              },
            ],
          },
        },
      },
    ],
  },
});
