import { expect, test, type CDPSession, type Page } from '@playwright/test';

interface KalState {
  state: string;
  jars: number[];
  placed: number;
  spilled: number;
  grains: number;
  drawCalls: number;
  triangles: number;
}
const state = (page: Page): Promise<KalState> =>
  page.evaluate(() => (window as unknown as { __kal: { state(): KalState } }).__kal.state());

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
}

test('loads cleanly and pours by touch', async ({ page, context, baseURL }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:')) problems.push(`outside request: ${r.url()}`);
  });

  await page.goto('/?debug=1&seed=123');
  await page.waitForFunction(() => '__kal' in window);
  await expect.poll(async () => (await state(page)).state, { timeout: 40_000 }).toBe('play');

  const cdp = await context.newCDPSession(page);
  const before = await state(page);

  // A drag on the empty sky turns the island and pours nothing.
  await touch(cdp, 'touchStart', 60, 90);
  await touch(cdp, 'touchMove', 200, 90);
  await touch(cdp, 'touchEnd');
  expect((await state(page)).placed).toBe(before.placed);

  await page.locator('.jar').nth(1).tap();
  await expect(page.locator('.jar').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await touch(cdp, 'touchStart', 195, 440);
  await expect.poll(async () => (await state(page)).jars[1]!, { timeout: 20_000 }).toBeLessThan(3500);
  await touch(cdp, 'touchEnd');

  const after = await state(page);
  expect(after.placed).toBeGreaterThan(before.placed);
  expect(after.jars[0]).toBe(4000);
  expect(after.grains + after.spilled).toBe(after.placed);
  expect(after.drawCalls).toBeLessThanOrEqual(60);
  expect(after.triangles).toBeLessThanOrEqual(120_000);
  expect(problems).toEqual([]);
});
