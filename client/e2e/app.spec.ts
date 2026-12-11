import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('StillWorks Music Live Responsive & Accessibility Audit', () => {
  test('renders login / app shell without horizontal overflow or critical a11y violations', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 2;
    });
    expect(overflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .disableRules(['color-contrast'])
      .analyze();
    expect(axeResults.violations.filter((v) => v.impact === 'critical')).toEqual([]);
    expect(consoleErrors.filter((e) => !e.includes('401'))).toEqual([]);
  });

  test('renders public /downloads page with APK CTA and no horizontal overflow', async ({ page }) => {
    await page.goto('/downloads', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);

    await expect(page.getByRole('link', { name: /Download Android APK/i })).toHaveAttribute(
      'href',
      '/apk/download'
    );

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 2;
    });
    expect(overflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .disableRules(['color-contrast'])
      .analyze();
    expect(axeResults.violations.filter((v) => v.impact === 'critical')).toEqual([]);
  });
});
