import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Where the page sends people, from its app-url meta tag. */
const APP = 'http://localhost:5480';

/** Collects console errors, uncaught errors and failed requests while a page is open. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`);
  });
  return problems;
}

for (const scheme of ['light', 'dark'] as const) {
  test(`loads cleanly and is accessible in ${scheme}`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    const problems = watch(page);
    const foreign: string[] = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(baseURL!)) foreign.push(request.url());
    });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
    await expect(page.getByRole('heading', { level: 1, name: 'Know who’s 6 minutes away' })).toBeVisible();
    // Scroll through, so every lazy screenshot loads.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((done) => setTimeout(done, 50));
      }
    });
    await page.waitForLoadState('networkidle');

    const width = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);
    expect(width[0], 'no sideways scroll').toBeLessThanOrEqual(width[1]);
    expect(problems).toEqual([]);
    // Fonts and screens are served with the page: nothing goes to another site.
    expect(foreign).toEqual([]);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  });
}

test('the code box opens the join screen with the code filled in', async ({ page }) => {
  await page.route(`${APP}/**`, (route) => route.fulfill({ contentType: 'text/html', body: 'join screen' }));
  await page.goto('/');
  const code = page.getByLabel('Have a trip code?');

  await code.fill('ab1');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByText('A trip code is 8 letters or numbers')).toBeVisible();

  // A pasted code is cleaned up: capitals, no spaces or dashes.
  await code.fill('k7qx-2p9t');
  await expect(code).toHaveValue('K7QX2P9T');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page).toHaveURL(`${APP}/join/K7QX2P9T`);
});

test('start buttons go to the app', async ({ page }) => {
  await page.goto('/');
  const starts = page.getByRole('link', { name: 'Start a trip' });
  await expect(starts.first()).toHaveAttribute('href', `${APP}/`);
  for (const href of await starts.evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
    expect(href).toBe(`${APP}/`);
  }
});

test('the theme button switches and is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Dark theme' });
  await expect(button).toHaveAttribute('aria-pressed', 'false');

  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(button).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('the questions open one at a time', async ({ page }) => {
  await page.goto('/');
  const first = page.getByRole('button', { name: 'Do my friends need an account?' });
  const third = page.getByRole('button', { name: 'How long does a trip last?' });
  await expect(first).toHaveAttribute('aria-expanded', 'true');

  await third.click();
  await expect(third).toHaveAttribute('aria-expanded', 'true');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('You choose 1, 2, 4 or 8 hours')).toBeVisible();
});
