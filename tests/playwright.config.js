const { defineConfig } = require('@playwright/test');

const browserName = process.env.BROWSER || 'chromium';
const executablePath = process.env.BROWSER_PATH;
const url = process.env.RAILHEAD_URL;

module.exports = defineConfig({
  testDir: '.',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  webServer: url ? undefined : { command: 'python3 -m http.server 8472 --directory ../site', port: 8472, stderr: 'ignore' },
  use: {
    baseURL: url || 'http://localhost:8472/',
    browserName,
    channel: browserName === 'chromium' && !executablePath ? 'chrome' : undefined,
    launchOptions: { executablePath },
    trace: 'retain-on-failure',
  },
});
