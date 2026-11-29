import { test, expect } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
test('generate, reverse, compare, switch mode, solve and download', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Step forward', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Step forward', exact: true }).click();
  await expect(page.getByTestId('step-number')).toHaveText('1');
  await page.getByRole('button', { name: 'Step backward', exact: true }).click();
  await expect(page.getByTestId('step-number')).toHaveText('0');
  await page.getByRole('button', { name: 'Step forward', exact: true }).click();
  await expect(page.getByTestId('step-number')).toHaveText('1');
  await page.getByRole('button', { name: 'Jump to end' }).click();
  await expect(page.getByText('COMPLETE', { exact: true })).toBeVisible();
  await mkdir('docs', { recursive: true });
  await page.screenshot({ path: 'docs/preview.png', fullPage: true });
  await page.getByRole('button', { name: 'Hex output', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Download maze' })).toBeEnabled();
  await page.getByLabel('Compare modes').check();
  await expect(page.getByRole('grid', { name: 'Comparison maze', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Non-perfect', exact: true }).click();
  await page.getByRole('button', { name: 'Apply / Generate', exact: true }).click();
  await expect(page.getByTestId('step-number')).toHaveText('0');
  await expect(page.getByRole('button', { name: 'Step forward', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Download maze' })).toBeDisabled();
  await page.getByRole('button', { name: '6 BFS search', exact: true }).click();
  await expect(page.locator('h2').filter({ hasText: 'BFS search' })).toHaveCount(2);
  await page.getByRole('button', { name: 'Jump to end' }).click();
  await expect(page.getByText('COMPLETE', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download maze' })).toBeEnabled();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download maze' }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe('maze.txt');
  expect(await readFile((await file.path())!, 'utf8')).toBe(
    await page.locator('.output pre').textContent(),
  );
  expect(errors).toEqual([]);
});
test('new configuration cancels old playback and editing stays unapplied', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
  await page.getByLabel('Seed', { exact: false }).fill('123');
  await expect(page.getByText('Seed 42', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Apply / Generate', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await expect(page.getByTestId('step-number')).toHaveText('0');
  await page.waitForTimeout(250);
  await expect(page.getByTestId('step-number')).toHaveText('0');
  await expect(page.getByText('Seed 123', { exact: true })).toBeVisible();
});
test('mobile layout has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Step forward', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('stage boundary pause and config import remain explicit', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await page.getByLabel('Pause at stage boundaries').check();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByTestId('step-number')).toHaveText('2');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
  await page.locator('input[type=file]').setInputFiles({
    name: 'config.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '# imported draft\nWIDTH=4\nHEIGHT=4\nENTRY=0,0\nEXIT=3,3\nPERFECT=False\nSEED=7\nOUTPUT_FILE=maze.txt\n',
    ),
  });
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('4');
  await expect(page.getByText('Seed 42', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Apply / Generate', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Step forward', exact: true })).toBeEnabled();
  await expect(page.getByTestId('step-number')).toHaveText('0');
  await expect(page.getByText('Seed 7', { exact: true })).toBeVisible();
  await expect(page.getByText('Small grid: the 42 pattern is omitted below 9 × 7.')).toBeVisible();
});

test('navy is default and theme preference survives reload without resetting playback', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Step forward', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Step forward', exact: true }).click();
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByTestId('step-number')).toHaveText('1');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
