// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  // tests/deep usa su propia config (playwright.deep.config.cjs, puerto 4174) y tests/qa-index-all son scripts de Node, no specs.
  testIgnore: ['deep/**', 'qa-index-all/**'],
  timeout: 90_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: ['--mute-audio'],
    },
  },
  webServer: {
    // server.cjs sirve el juego estático y además inyecta window.__pw, que usa game.spec.cjs.
    command: 'node tests/server.cjs',
    url: 'http://127.0.0.1:4173/index-all.html',
    reuseExistingServer: true,
    timeout: 20_000,
  },
});
