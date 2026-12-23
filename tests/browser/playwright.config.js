import { defineConfig } from '@playwright/test';

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  timeout: 20_000,
  outputDir: '../../test-results',
  use: { viewport: { width: 390, height: 844 } },
});
