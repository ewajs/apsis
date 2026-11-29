import type { Page } from '@playwright/test';

/**
 * Zooms the view by `factor` (2 is twice as close), as the tool column's + and − do. A
 * touch screen has no such buttons (step 10.2: it pinches), so tests about something else
 * send the same intent the buttons send.
 */
export async function zoomBy(page: Page, factor: number): Promise<void> {
  await page.evaluate((detail) => {
    document
      .querySelector('apsis-app')!
      .dispatchEvent(new CustomEvent('zoom-by', { detail, bubbles: true, composed: true }));
  }, factor);
}

/** Opens the tool column's menu and chooses the item named `name` in it. */
export async function chooseTool(page: Page, name: string | RegExp): Promise<void> {
  await page.getByRole('button', { name: /^(More tools|Más herramientas)$/ }).click();
  await page.getByRole('menu').locator('button', { hasText: name }).click();
}
