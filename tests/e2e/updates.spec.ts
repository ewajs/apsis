import { expect, test } from '@playwright/test';

// Updates while open (ADR 0018). A real new version takes two builds; these check the
// parts around it: the address a reload comes back to, the notice after an update's
// reload, and the one reload when the 3D view's code has gone from the server.

test.use({ locale: 'es-AR' });

test('keeps the view and the playing speed in the address', async ({ page }) => {
  await page.goto('./?t=2026-11-01T00:00Z&play=day&backend=webgl2');
  await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
  await expect(page).toHaveURL(/play=day/);
  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect(page).not.toHaveURL(/play=/);
  await page.getByRole('button', { name: 'Vista en 3D' }).click();
  await expect(page).toHaveURL(/view=3d/);
  await page.getByRole('button', { name: 'Mapa en 2D' }).click();
  await expect(page).not.toHaveURL(/view=/);
});

test('says it updated after an update’s reload, once', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
  // What the page writes just before reloading into a new version.
  await page.evaluate(() => sessionStorage.setItem('apsis.updated', '1'));
  await page.reload();
  await expect(page.getByRole('status')).toHaveText(/^Apsis se actualizó · v\d+\.\d+\.\d+$/);
  await page.reload();
  await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
  await expect(page.getByText(/se actualizó/)).toHaveCount(0);
});

test.describe('with the 3D view’s code gone from the server', () => {
  // Straight from the network: the service worker would answer from its precache.
  test.use({ serviceWorkers: 'block' });

  test('reloads once, back where it was, then says 3D can’t start', async ({ page }) => {
    await page.route(/solar-scene.*\.js$/, (route) => route.fulfill({ status: 404 }));
    let loads = 0;
    page.on('load', () => loads++);
    await page.goto('./?t=2026-11-23T12:00Z&focus=jupiter');
    await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
    await page.getByRole('button', { name: 'Vista en 3D' }).click();
    await expect.poll(() => loads).toBe(2);
    await expect(page.getByRole('status')).toContainText('vista 3D');
    expect(loads).toBe(2);
    await expect(page).toHaveURL(/t=2026-11-23T12(%3A|:)00Z.*focus=jupiter/);
    expect(await page.evaluate(() => sessionStorage.getItem('apsis.reloaded-at'))).not.toBeNull();
  });
});
