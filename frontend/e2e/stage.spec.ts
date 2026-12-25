import { expect, test, type Page } from '@playwright/test';

async function login(page: Page, role = '3D 客户端') {
  await page.goto('/login');
  await page.getByRole('button', { name: role, exact: true }).click();
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(role === '3D 客户端' ? /\/client$/ : /\/admin$/);
}

test('教师卡追问、全屏字幕和跨页草稿延续到确认清空', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'speechSynthesis', { value: undefined }));
  await login(page);
  const input = page.getByLabel('输入消息');
  await page.getByRole('button', { name: '唤醒对话' }).click();
  await page.getByRole('button', { name: '介绍一下林知远老师' }).click();
  const profile = page.getByLabel('林知远的教师信息').first();
  await profile.getByText('查看详情').click();
  await profile.getByRole('button', { name: '继续提问' }).click();
  await expect(input).toHaveValue('林知远老师的');
  await page.getByRole('button', { name: '全屏展示' }).click();
  await expect(input).toHaveValue('林知远老师的');
  await input.fill('林知远老师的办公室在哪');
  await input.press('Enter');
  await expect(page.locator('.amber-subtitle')).toContainText('信息楼');
  const subtitles = page.getByRole('button', { name: '字幕', exact: true });
  await expect(subtitles).toBeDisabled();
  await page.getByRole('button', { name: '退出全屏' }).click();
  await input.fill('未发出的草稿');
  await page.getByRole('link', { name: '设置', exact: true }).click();
  await page.getByRole('button', { name: /试\s*听/ }).click();
  await expect(page.getByText(/当前无法播放语音/)).toBeVisible();
  await page.getByRole('link', { name: '返回对话' }).click();
  await expect(input).toHaveValue('未发出的草稿');
  await expect(profile).toBeVisible();
  await input.press('Enter');
  await expect(page.getByText(/请先点击“唤醒对话”/)).toBeVisible();
  await expect(input).toHaveValue('未发出的草稿');
  await page.getByRole('button', { name: '清空对话' }).click();
  await page.getByRole('button', { name: '确认清空' }).click();
  await expect(profile).toHaveCount(0);
  await expect(input).toHaveValue('');
});

test('模拟浏览器朗读时，字幕可以即时开关且不影响播放', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: {
      speak: (line: SpeechSynthesisUtterance) => line.dispatchEvent(new Event('start')),
      cancel: () => undefined,
    } });
  });
  await login(page);
  await expect(page.locator('.amber-scene')).toHaveAttribute('data-status', 'ready', { timeout: 35_000 });
  await page.getByRole('button', { name: '全屏展示' }).click();
  await page.getByRole('button', { name: '唤醒对话' }).click();
  const text = page.locator('.amber-subtitle');
  const toggle = page.getByRole('button', { name: '字幕', exact: true });
  await expect(text).toBeVisible();
  await toggle.click();
  await expect(text).toHaveCount(0);
  await expect(page.getByText('浏览器朗读', { exact: true })).toBeVisible();
  await toggle.click();
  await expect(text).toBeVisible();
  await page.getByRole('button', { name: '打断' }).click();
  await expect(text).toHaveCount(0);
  await page.getByRole('button', { name: '退出全屏' }).click();
  await page.getByRole('button', { name: '收起菜单' }).click();
  await page.getByRole('button', { name: '唤醒对话' }).click();
  await expect(text).toBeVisible();
  for (const [width, height] of [[320, 640], [568, 320], [667, 375], [844, 390], [1061, 680]]) {
    await page.setViewportSize({ width, height });
    const controls = page.locator('.amber-lenses,.amber-present,.amber-composer,.amber-stage-play,.amber-subtitle');
    await expect(controls).toHaveCount(5);
    const fits = await controls.evaluateAll((nodes) => {
      const boxes = nodes.map((node) => node.getBoundingClientRect());
      return boxes.every((a, i) =>
        a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= innerHeight &&
        boxes.slice(i + 1).every((b) =>
          a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom));
    });
    expect(fits, `舞台控件越界或重叠 ${width}×${height}`).toBe(true);
  }
});

test('三档镜头与展示模式不重新加载模型，手机上可继续使用对话框', async ({ page }, info) => {
  let requests = 0;
  page.on('request', (req) => { if (req.url().endsWith('.glb')) requests++; });
  await login(page);
  const stage = page.getByRole('region', { name: '数字人舞台' });
  await expect(stage).toHaveAttribute('data-status', 'ready', { timeout: 35_000 });
  await expect(stage.getByRole('button', { name: '半身' })).toHaveAttribute('aria-pressed', 'true');
  const loaded = requests;
  expect(loaded).toBeGreaterThan(0);
  const capture = async (name: string) => {
    // 在镜头阻尼过渡完成后记录构图，供开发时人工检查。
    await page.waitForTimeout(1250);
    await page.screenshot({ path: info.outputPath(name + '.png') });
  };
  await capture('half');
  for (const frame of ['全身', '近景']) {
    const button = stage.getByRole('button', { name: frame });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await capture(frame === '全身' ? 'full' : 'close');
  }
  await stage.getByRole('button', { name: '全屏展示' }).click();
  await expect(page.getByLabel('智能交互工作台')).toHaveCount(0);
  await expect(stage.getByRole('button', { name: '退出全屏' })).toBeVisible();
  await capture('present');
  await stage.getByRole('button', { name: '退出全屏' }).click();
  await expect(page.getByLabel('输入消息')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await stage.getByRole('button', { name: '半身' }).click();
  await expect(page.getByLabel('输入消息')).toBeInViewport();
  await capture('mobile');
  await page.getByRole('button', { name: '收起菜单' }).click();
  await expect(stage.getByRole('button', { name: '展开菜单' })).toBeVisible();
  await capture('mobile-collapsed');
  await stage.getByRole('button', { name: '展开菜单' }).click();
  await expect(page.getByLabel('输入消息')).toBeVisible();
  await stage.getByRole('button', { name: '近景' }).click();
  await capture('mobile-close');
  expect(requests).toBe(loaded);
});

test('模型加载失败后可恢复，并可进入、打断、退出讲解', async ({ page }, info) => {
  await page.route('**/*.glb', (route) => route.abort());
  await page.addInitScript(() => {
    // 不依赖本机音频设备。测试浏览器无可用朗读引擎的处理。
    Object.defineProperty(window, 'speechSynthesis', { value: undefined });
  });
  await login(page);
  await expect(page.getByText('写实形象未能加载', { exact: false })).toBeVisible();
  await expect(page.locator('.amber-stage canvas')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: info.outputPath('fallback.png') });
  await page.unroute('**/*.glb');
  await page.getByRole('button', { name: '重试' }).click();
  await expect(page.locator('.amber-scene')).toHaveAttribute('data-status', 'ready', { timeout: 35_000 });
  await page.getByRole('button', { name: '唤醒对话' }).click();
  await page.getByRole('button', { name: '开始讲解' }).click();
  await expect(page.getByText('讲解中', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '收起菜单' }).click();
  await expect(page.locator('.amber-subtitle')).toContainText('欢迎各位老师');
  await page.screenshot({ path: info.outputPath('subtitles.png') });
  await page.getByRole('button', { name: '结束讲解' }).click();
  await expect(page.locator('.amber-subtitle')).toHaveCount(0);
  await page.getByRole('button', { name: '展开菜单' }).click();
  await expect(page.getByText('聆听中', { exact: true })).toBeVisible();
});

test('普通账号无法修改公共数字人，工作台别名使用相同的权限校验', async ({ page }) => {
  await login(page, '用户工作台');
  await page.goto('/workspace/digital-humans');
  await expect(page).toHaveURL(/\/admin\/digital-humans$/);
  await expect(page.getByText('只读').first()).toBeVisible();
  await expect(page.getByText('删除', { exact: true })).toHaveCount(0);
  await page.goto('/admin/digital-humans/dh-1/form');
  await expect(page.getByText('数字人不存在或无权编辑')).toBeVisible();
  await page.goto('/admin/digital-humans/new');
  await expect(page.locator('#human-owner')).toBeDisabled();
  await page.evaluate(() => {
    const key = 'amber_dh_auth_session';
    const saved = JSON.parse(sessionStorage.getItem(key)!);
    saved.user.permissions = [];
    sessionStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto('/workspace/digital-humans');
  await expect(page.getByText('无访问权限')).toBeVisible();
});

test('公共知识库保留查看入口，普通用户不能在详情内上传或增删问答', async ({ page }) => {
  await login(page, '用户工作台');
  await page.goto('/workspace/knowledge-qa');
  await page.getByRole('button', { name: '查看问答' }).first().click();
  const detail = page.getByRole('dialog');
  await expect(detail).toContainText('只读');
  await expect(detail).toContainText('如何唤醒数字人进行对话？');
  await expect(detail.getByRole('button', { name: /添加问答|批量/ })).toHaveCount(0);
  await expect(detail.getByRole('checkbox')).toHaveCount(0);
  await page.goto('/workspace/knowledge-docs');
  await page.getByRole('button', { name: '查看文件' }).first().click();
  await expect(detail).toContainText('只读');
  await expect(detail.locator('input[type=file]')).toHaveCount(0);
});

test('按需加载的管理看板和资源页面可打开，公共数字人保留管理员操作', async ({ page }) => {
  await login(page, '管理员');
  await expect(page.getByRole('heading', { name: '系统数据概览' })).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.goto('/admin/resources/doc');
  await expect(page.getByRole('heading', { name: '文档资源（二期）' })).toBeVisible();
  await page.goto('/admin/digital-humans');
  await expect(page.getByRole('button', { name: /编\s*辑/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /删\s*除/ }).first()).toBeVisible();
});

test('无 WebGL、无朗读引擎时仍可问答、重读文字和打开关联资源', async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { value: undefined });
    const canvas = HTMLCanvasElement.prototype;
    const original = canvas.getContext;
    Object.defineProperty(canvas, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        return type.includes('webgl') ? null : Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
  await login(page);
  await expect(page.getByText('3D 显示不可用', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '唤醒对话' }).click();
  await page.getByRole('button', { name: '如何唤醒数字人进行对话？' }).click();
  await expect(page.getByText('演示 · 知识库回答')).toBeVisible();
  await expect(page.getByText('仅显示文字', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重新朗读' }).click();
  await expect(page.getByText('演示 · 知识库回答')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('answer.png') });
  await page.getByLabel('输入消息').fill('技术白皮书');
  await page.getByLabel('输入消息').press('Enter');
  await page.getByRole('button', { name: /白皮书.pdf/ }).click();
  await expect(page.getByRole('dialog')).toContainText('数字人讲解词');
  await expect(page.getByText('仅显示文字', { exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).last().click();
  await expect(page.getByText('仅显示文字', { exact: true })).toHaveCount(0);
});
