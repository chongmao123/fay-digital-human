import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: 'http://127.0.0.1:4175',
    channel: process.platform === 'win32' ? 'msedge' : 'chromium',
    viewport: { width: 1280, height: 720 },
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--mute-audio'] },
  },
  // 第二个预览走 HTTP 请求路径，由测试拦截 /api。代理也指向未使用的本地端口，隔离个人 .env。
  webServer: [4175, 4176].map((port) => ({
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,
    env: { VITE_USE_MOCK: String(port === 4175), BACKEND_PROXY_TARGET: 'http://127.0.0.1:1' },
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  })),
});
