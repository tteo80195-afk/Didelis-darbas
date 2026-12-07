import { expect, test, type Page } from '@playwright/test';

/** Plan millimetres -> screen pixels through the 2D plan's flipped group. */
async function toScreen(page: Page, x: number, y: number) {
  return page.evaluate(([px, py]) => {
    const g = document.querySelector('[data-testid=plan] g') as SVGGElement;
    const p = new DOMPoint(px, py).matrixTransform(g.getScreenCTM()!);
    return { x: p.x, y: p.y };
  }, [x, y] as const);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-testid=panel]')).toContainText('LT-08');
});

test('every archetype can be created from the gallery without warnings', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const id of ['LT-07', 'LT-08', 'LT-16', 'LT-17']) {
    await page.getByText('Naujas iš archetipo').click();
    await page.locator('[data-testid=gallery] button', { hasText: id }).click();
    await expect(page.locator('[data-testid=gallery-selected]')).toContainText(id);
    await page.locator('[data-testid=create]').click();
    await expect(page.locator('[data-testid=panel]')).toContainText(id);
    await expect(page.locator('[data-testid=panel]')).not.toContainText('⚠');
  }
  expect(errors).toEqual([]);
});

test('select a wall in the plan, drag its corner, undo', async ({ page }) => {
  const p = await toScreen(page, 3600, -100);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('[data-testid=panel]')).toContainText('Siena W01');
  await expect(page.locator('[data-testid=panel]')).toContainText('10.00 m');
  const h = (await page.locator('[data-testid=handle-1]').boundingBox())!;
  const to = await toScreen(page, 11000, 0);
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('[data-testid=panel]')).toContainText('11.00 m');
  await page.keyboard.press('Control+z');
  await expect(page.locator('[data-testid=panel]')).toContainText('10.00 m');
});

test('draw a wall and place a window in it', async ({ page }) => {
  await page.locator('[data-testid=tool-wall]').click();
  for (const [x, y] of [[5500, 4950], [5500, 9000]] as const) {
    const s = await toScreen(page, x, y);
    await page.mouse.move(s.x, s.y);
    await page.mouse.click(s.x, s.y);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid=panel]')).toContainText('Siena W-1');
  await page.locator('[data-testid=tool-window]').click();
  const w = await toScreen(page, 10000, 5000); // a free spot on W02 (its windows sit at 2.1–3.3 m and 6.3–7.2 m)
  await page.mouse.click(w.x, w.y);
  await expect(page.locator('[data-testid=panel]')).toContainText('Langas O-1');
});

test('variants are independent and survive a reload', async ({ page }) => {
  await page.locator('[data-testid=versions-button]').click();
  await page.locator('[data-testid=duplicate-variant]').click();
  await page.locator('[data-testid=versions-button]').click();
  await page.locator('[data-testid=plan] polygon[stroke-dasharray]').first().click({ force: true, position: { x: 3, y: 3 } });
  await page.locator('[data-testid=panel] select').first().selectOption('hip');
  await page.locator('[data-testid=variant-select]').selectOption({ index: 0 });
  await page.locator('[data-testid=plan] polygon[stroke-dasharray]').first().click({ force: true, position: { x: 3, y: 3 } });
  await expect(page.locator('[data-testid=panel] select').first()).toHaveValue('gable');
  await page.reload();
  await expect(page.locator('[data-testid=variant-select] option')).toHaveCount(2);
});

test('clicking the 3D view selects what was hit', async ({ page }) => {
  const c = (await page.locator('[data-testid=view3d] canvas').boundingBox())!;
  await page.mouse.click(c.x + c.width * 0.62, c.y + c.height * 0.62);
  await expect(page.locator('[data-testid=panel]')).toContainText(/Siena|Langas|Stogas|Durys/i);
});
