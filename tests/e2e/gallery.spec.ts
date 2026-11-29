import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'es-AR' });

const card = (page: Page) => page.locator('object-card');
const thumbnails = (page: Page) =>
  card(page).getByRole('list', { name: 'Imágenes' }).getByRole('button');

test('a mission’s story shows its pictures; one opens large, with its credit', async ({
  page,
}, testInfo) => {
  const fetched: string[] = [];
  page.on('request', (request) => {
    if (/\/gallery\/.+\.webp$/.test(request.url())) fetched.push(request.url());
  });
  await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=juno');
  await expect(card(page).getByRole('heading', { name: 'Juno' })).toBeVisible();
  if (testInfo.project.name !== 'desktop') {
    // On a phone the story waits behind "More", and so do its pictures.
    await expect(thumbnails(page).first()).toBeHidden();
    expect(fetched).toEqual([]);
    await card(page)
      .getByRole('button', { name: /^Más sobre / })
      .click();
  }
  await expect(thumbnails(page)).toHaveCount(4);
  const first = thumbnails(page).first();
  await expect(first.getByRole('img', { name: /Juno sobre Júpiter/ })).toBeVisible();

  await first.click();
  const viewer = page.getByRole('dialog', { name: 'Imágenes' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('img', { name: /Juno sobre Júpiter/ })).toBeVisible();
  await expect(viewer.getByRole('link', { name: 'NASA/JPL-Caltech' })).toBeVisible();
  await expect(viewer).toContainText('dominio público');
  await expect(viewer).toContainText('1 de 4');

  await viewer.getByRole('button', { name: 'Imagen siguiente' }).click();
  await expect(viewer).toContainText('2 de 4');
  await expect(viewer.getByRole('link', { name: 'NASA/Jack Pfaller' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(viewer).toContainText('4 de 4');

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(first).toBeFocused();
});

test('a picture under a Creative Commons licence links to it', async ({ page }, testInfo) => {
  await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=rosetta');
  if (testInfo.project.name !== 'desktop') {
    await card(page)
      .getByRole('button', { name: /^Más sobre / })
      .click();
  }
  await thumbnails(page).nth(2).click();
  const viewer = page.getByRole('dialog', { name: 'Imágenes' });
  await expect(viewer.getByRole('link', { name: 'CC BY-SA 3.0 IGO' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/3.0/igo/',
  );
  await viewer.getByRole('button', { name: 'Cerrar' }).click();
  await expect(viewer).toBeHidden();
});
