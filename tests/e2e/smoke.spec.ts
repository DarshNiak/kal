import { expect, test, type CDPSession, type Page } from '@playwright/test';

interface KalState {
  state: string;
  jars: number[];
  placed: number;
  spilled: number;
  grains: number;
  layers: number;
  pull: number;
  clock: number;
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

test('pulls the cord: 60% springs back, a full pull adds exactly one layer', async ({ page, context }) => {
  await page.goto('/?debug=1&seed=123');
  await page.waitForFunction(() => '__kal' in window);
  const cdp = await context.newCDPSession(page);
  const x = 346;
  const y = 844 * 0.58;

  await touch(cdp, 'touchStart', x, y);
  await touch(cdp, 'touchMove', x, y + 844 * 0.26 * 0.7); // thumb travel for about 60%
  const pulled = (await state(page)).pull;
  expect(pulled).toBeGreaterThan(0.55);
  expect(pulled).toBeLessThan(0.65);
  await touch(cdp, 'touchEnd');
  await expect.poll(async () => (await state(page)).pull).toBe(0);
  expect((await state(page)).clock).toBe(-1);

  await touch(cdp, 'touchStart', x, y);
  await touch(cdp, 'touchMove', x, y + 200);
  await touch(cdp, 'touchMove', x, y + 310);
  await touch(cdp, 'touchEnd');
  expect((await state(page)).clock).toBeGreaterThanOrEqual(0);
  await expect.poll(async () => (await state(page)).layers, { timeout: 40_000 }).toBe(1);
  await page.waitForTimeout(500);
  expect((await state(page)).layers).toBe(1);
});

test('shows every moment of the Press', async ({ page }, info) => {
  await page.goto('/?debug=1&seed=5');
  await page.waitForFunction(() => '__kal' in window);
  await page.evaluate(() => {
    const k = (window as unknown as { __kal: { pour(m: number, x: number, y: number, n: number): void } }).__kal;
    for (let i = 0; i < 40; i++) {
      k.pour(1, 24, 44, 33);
      k.pour(2, 42, 46, 33);
      k.pour(3, 33, 52, 33);
    }
  });
  await expect.poll(async () => (await state(page)).state, { timeout: 40_000 }).toBe('play');
  for (const ms of [0, 230, 700, 1200, 2000]) {
    await page.evaluate((t) => (window as unknown as { __kal: { seek(t: number): void } }).__kal.seek(t), ms);
    await page.waitForTimeout(300);
    const s = await state(page);
    expect(s.clock).toBe(ms);
    expect(s.drawCalls).toBeLessThanOrEqual(60);
    expect(s.triangles).toBeLessThanOrEqual(120_000);
    await page.screenshot({ path: info.outputPath(`press-${String(ms).padStart(4, '0')}.png`), scale: 'css' });
  }
});

test('teaches without words when nobody touches the screen', async ({ page }) => {
  await page.goto('/?debug=1&seed=123');
  await page.waitForFunction(() => '__kal' in window);
  // The ghost finger really pours sand…
  await expect.poll(async () => (await state(page)).jars[0]!, { timeout: 40_000 }).toBeLessThan(4000);
  // …and later really pulls the cord, but only halfway, and never presses.
  await page.waitForFunction(
    () => (window as unknown as { __kal: { state(): KalState } }).__kal.state().pull > 0.4,
    null,
    { timeout: 40_000 },
  );
  await expect.poll(async () => (await state(page)).pull, { timeout: 10_000 }).toBe(0);
  expect((await state(page)).clock).toBe(-1);
});
