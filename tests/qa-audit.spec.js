import { expect, test } from '@playwright/test';

test.setTimeout(60_000);

const routes = [
  { path: '/', selector: 'main, [class*="landing"], #root' },
  { path: '/partner', selector: '#owner-auth-title' },
  { path: '/client', selector: 'input[type="email"]' },
  { path: '/staff', selector: '#staff-login-title' }
];

const parseRgb = (value) => {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const channels = match[1].split(',').map((part) => Number(part.trim()));
  return channels.slice(0, 3);
};

const luminance = (rgb) => {
  const values = rgb.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
};

const contrastRatio = (foreground, background) => {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
};

const auditPage = async (page, path, selector) => {
  const consoleErrors = [];
  const notFoundResponses = [];

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() === 404 && response.url().startsWith('http://127.0.0.1:4173')) {
      notFoundResponses.push(response.url());
    }
  });

  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.locator(selector).first()).toBeVisible({ timeout: 15_000 });
  await page.waitForLoadState('networkidle').catch(() => {});

  expect(consoleErrors, `Console errors on ${path}: ${consoleErrors.join('\n')}`).toEqual([]);
  expect(notFoundResponses, `404 responses on ${path}: ${notFoundResponses.join('\n')}`).toEqual([]);
};

test.describe('Automated QA audit', () => {
  test('prepares the store preview and upgrades starter services automatically', async ({ page }) => {
    let aiRequestBody;
    await page.route('**/functions/v1/ai-assistant*', async (route) => {
      aiRequestBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          result: JSON.stringify([
            { title: 'خدمة مقترحة بالذكاء الاصطناعي', total_price: 65, deposit_amount: 20, duration_minutes: 30 },
            { title: 'خدمة ذكية ثانية', total_price: 90, deposit_amount: 25, duration_minutes: 45 },
            { title: 'خدمة ذكية ثالثة', total_price: 120, deposit_amount: 35, duration_minutes: 60 }
          ])
        })
      });
    });

    await page.goto('/partner/register', { waitUntil: 'domcontentloaded' });
    await page.locator('#register-business-name').fill('صالون أمينة');
    await page.locator('#register-business-type').selectOption({ label: 'صالون حلاقة رجالية' });

    const preview = page.locator('[aria-label="معاينة المتجر"]');
    await expect(preview).toBeVisible();
    await expect(page.locator('#register-bio')).toHaveValue(/صالون أمينة/);
    await expect(page.locator('input[aria-label^="اسم الخدمة"]')).toHaveCount(3);
    await expect.poll(() => aiRequestBody?.businessCategory).toBe('صالون حلاقة رجالية - صالون أمينة');
    await expect(page.locator('input[aria-label="اسم الخدمة 1"]')).toHaveValue('خدمة مقترحة بالذكاء الاصطناعي');
  });

  for (const route of routes) {
    test(`loads ${route.path} without runtime or 404 errors`, async ({ page }) => {
      await auditPage(page, route.path, route.selector);
    });
  }

  test('does not redirect customer routes to the partner dashboard', async ({ page }) => {
    await page.goto('/client', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('input[type="email"]').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(500);

    expect(new URL(page.url()).pathname).toBe('/client');
    await expect(page).not.toHaveURL(/\/partner\/dashboard/);
  });

  test('keeps inputs readable in light and dark themes', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
      await page.addInitScript((selectedTheme) => {
        localStorage.setItem('arboon_theme', selectedTheme);
      }, theme);
      await page.goto('/partner', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#owner-email')).toBeVisible({ timeout: 15_000 });

      const inputStyles = await page.locator('#owner-email').evaluate((input) => {
        const style = getComputedStyle(input);
        return {
          color: style.color,
          backgroundColor: style.backgroundColor
        };
      });
      const foreground = parseRgb(inputStyles.color);
      const background = parseRgb(inputStyles.backgroundColor);

      expect(foreground).not.toBeNull();
      expect(background).not.toBeNull();
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('has no horizontal overflow on mobile', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Mobile-only viewport audit');

    for (const route of routes) {
      await page.goto(route.path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator(route.selector).first()).toBeVisible({ timeout: 15_000 });
      const dimensions = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth
      }));
      expect(dimensions.documentWidth, `Horizontal overflow on ${route.path}`).toBeLessThanOrEqual(
        dimensions.viewportWidth
      );
    }
  });
});
