const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/deep',
  testMatch: /.*\.spec\.js$/,
  timeout: 180_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    headless: true,
    viewport: { width: 1280, height: 720 },
    actionTimeout: 15_000,
    trace: 'off',
    video: 'off',
    launchOptions: {
      args: ['--mute-audio'],
    },
  },
  webServer: {
    command: 'node tests/deep/server.js',
    url: 'http://127.0.0.1:4174/index-all.html',
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    { name: 'deep', use: { viewport: { width: 1280, height: 720 } } },
  ],
});
