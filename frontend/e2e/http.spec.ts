import { expect, test } from '@playwright/test';
import { mockDigitalHumans, mockUsers } from '../src/api/mockData';

test.use({ baseURL: 'http://127.0.0.1:4176' });

test('HTTP 模式不预填密码，列表失败可重试，缺少 TTS 时仍能问答，401 退出登录', async ({ page }) => {
  let listReady = false;
  let expired = false;
  let attempts = 0;
  const chats: unknown[] = [];
  const speech: unknown[] = [];
  const token = 'test-session';
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined });
  });
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/auth/login') {
      return route.fulfill({ json: {
        token, user: mockUsers[1], remember30Days: true, expiresAt: Date.now() + 60_000,
      } });
    }
    if (expired || req.headers().authorization !== 'Bearer ' + token) {
      return route.fulfill({ status: 401, json: { message: '登录已过期' } });
    }
    switch (path) {
      case '/api/digital-humans':
        return listReady ? route.fulfill({ json: [mockDigitalHumans[0]] })
          : route.fulfill({ status: 503, json: { message: '稍后再试' } });
      case '/api/client/chat':
        chats.push(req.postDataJSON());
        if (req.postDataJSON().question === '介绍一下示例老师') {
          if (++attempts === 1) return route.fulfill({ status: 503, json: { message: '暂时不可用' } });
          return route.fulfill({ json: { replyText: '示例，教授。研究方向为计算机图形学。', source: 'knowledge_base' } });
        }
        return route.fulfill({ json: { replyText: '来自接口的回答', source: 'knowledge_base', matchedResources: [] } });
      case '/api/teachers':
        return route.fulfill({ json: { code: 0, data: { total: 1, items: [
          { name: '示例', title: '教授', enabled: true, research: '计算机图形学' },
        ] } } });
      case '/api/client/tts':
        speech.push(req.postDataJSON());
        return route.fulfill({ status: 404, json: { message: '语音不可用' } });
      case '/api/client/hot-update':
        return route.fulfill({ json: { hasUpdate: false } });
      case '/api/client/weather':
        return route.fulfill({ json: { city: '北京', temperature: '5°C', condition: '晴', icon: 'sunny' } });
      default:
        return route.fulfill({ json: [] });
    }
  });

  await page.goto('/login');
  await expect(page.getByText('快速填充演示账号')).toHaveCount(0);
  const account = page.getByPlaceholder('请输入账号');
  const password = page.getByPlaceholder('请输入密码');
  await expect(account).toHaveValue('');
  await expect(password).toHaveValue('');
  await account.fill('teacher01');
  await password.fill('test-only');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByText('无法加载数字人')).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('amber_dh_auth_session'));
  expect(saved).toContain(token);
  expect(saved).not.toContain('test-only');
  listReady = true;
  await page.getByRole('button', { name: '重新加载' }).click();
  await page.getByRole('button', { name: '唤醒对话' }).click();
  await expect(page.getByText('仅显示文字', { exact: true })).toBeVisible();
  const input = page.getByLabel('输入消息');
  await input.fill('测试问题');
  await input.press('Enter');
  await expect(page.getByText('来自接口的回答')).toBeVisible();
  await expect(page.getByText('仅显示文字', { exact: true })).toBeVisible();
  expect(chats).toEqual([{ digitalHumanId: 'dh-1', question: '测试问题', history: [] }]);
  expect(speech.at(-1)).toEqual({ text: '来自接口的回答', voice: 'zh-CN-XiaoxiaoNeural', rate: 1 });
  await input.fill('介绍一下示例老师');
  await input.press('Enter');
  await page.getByRole('button', { name: /重\s*试/, exact: true }).click();
  await expect(page.getByLabel('示例的教师信息')).toContainText('计算机图形学');
  await expect(page.getByText('介绍一下示例老师', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(chats[1]).toEqual(chats[2]);
  expired = true;
  await input.fill('新问题');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/login$/);
  await expect(password).toHaveValue('');
  expect(await page.evaluate(() => localStorage.getItem('amber_dh_auth_session'))).toBeNull();
});
