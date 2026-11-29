import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'es-AR' });

const ring = (page: Page) => page.locator('solar-map circle.selection');

/** Opens the picker and types into its search. */
async function search(page: Page, text: string) {
  // Named for the selection once there is one: "Elegido: Júpiter. Buscar otro".
  await page.getByRole('button', { name: /Buscar una misión|Buscar otro/ }).click();
  await page.getByRole('searchbox', { name: 'Buscar una misión o un planeta' }).fill(text);
}

test.beforeEach(async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-23T12:00Z');
  await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
});

test('finds by name, agency or target, accents and case aside', async ({ page }) => {
  await search(page, 'JUPI');
  const list = page.locator('body-picker li');
  // Júpiter by name; Juno and Europa Clipper by where they're going.
  await expect(list.getByRole('button', { name: /^Júpiter/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Juno/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Europa Clipper/ })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Marte/ })).toHaveCount(0);
  // Enter takes the first name that matches, ahead of mentions.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=jupiter/);
  await expect(ring(page)).toHaveAttribute('data-selected', 'jupiter');
  await expect(page.getByRole('button', { name: 'Elegido: Júpiter. Buscar otro' })).toBeVisible();

  await search(page, 'zzz');
  await expect(page.getByText('Nada coincide con «zzz».')).toBeVisible();
});

test('takes time to an ended mission’s last days', async ({ page }) => {
  await search(page, 'cassini');
  await page
    .locator('body-picker li')
    .getByRole('button', { name: /^Cassini/ })
    .click();
  await expect(page).toHaveURL(/t=2017-09-14T00(%3A|:)00Z.*focus=cassini/);
  await expect(ring(page)).toHaveAttribute('data-selected', 'cassini');
  await expect(page.locator('time-slider time')).toContainText('2017');
});

test('selects what you tap on the map, and clears it', async ({ page }) => {
  const saturn = (await page.locator('solar-map [data-body="saturn"] circle').boundingBox())!;
  // A little off the marker: a finger's worth.
  await page.mouse.click(saturn.x + saturn.width / 2 + 8, saturn.y + saturn.height / 2 + 6);
  await expect(page).toHaveURL(/focus=saturn/);
  await expect(ring(page)).toHaveAttribute('data-selected', 'saturn');
  // The pill's ×; the card has one too.
  await page.locator('body-picker').getByRole('button', { name: 'Quitar la selección' }).click();
  await expect(ring(page)).toHaveCount(0);
  // What the 3D camera centres on stays (ADR 0019).
  await expect(page).toHaveURL(/focus=saturn/);
});

test('does nothing when you tap empty space on the map', async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=saturn');
  await expect(ring(page)).toHaveAttribute('data-selected', 'saturn');
  const map = (await page.locator('solar-map').boundingBox())!;
  const address = page.url();
  await page.mouse.click(map.x + map.width - 30, map.y + map.height * 0.6);
  await page.waitForTimeout(300);
  expect(page.url()).toBe(address);
  await expect(ring(page)).toHaveAttribute('data-selected', 'saturn');
});

test('opens on the selection in the address', async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=juno');
  await expect(ring(page)).toHaveAttribute('data-selected', 'juno');
  await expect(page.getByRole('button', { name: 'Elegido: Juno. Buscar otro' })).toBeVisible();
});

test.describe('the card', () => {
  const card = (page: Page) => page.locator('object-card');
  const fact = (page: Page, term: string) =>
    card(page).locator('dl > div', { hasText: term }).locator('dd');

  test('says how far, how long a signal takes and how fast, and the milestones', async ({
    page,
  }) => {
    await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=voyager-1');
    await expect(card(page).getByRole('heading', { name: 'Voyager 1' })).toBeVisible();
    await expect(card(page)).toContainText('NASA · el espacio interestelar · En curso');
    // A light-day from Earth since 18 November 2026: the catalogue and the data agree.
    await expect(fact(page, 'Una señal desde la Tierra tarda')).toHaveText(/^24 h \d+ min$/);
    await expect(fact(page, 'Distancia al Sol')).toHaveText(/^17\d UA$/);
    await expect(fact(page, 'Velocidad respecto del Sol')).toHaveText(/^1[67],\d km\/s$/);
    await expect(card(page)).toContainText('Último hito · 18 nov 2026');
  });

  test('describes a planet without measuring Earth from itself', async ({ page }) => {
    await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=earth');
    const earth = page.locator('object-card');
    await expect(earth).toContainText('Planeta');
    await expect(
      earth.locator('dl > div', { hasText: 'Distancia al Sol' }).locator('dd'),
    ).toHaveText(/^0,98\d UA$/);
    await expect(earth.getByText('Distancia a la Tierra')).toHaveCount(0);
  });

  test('closes, clearing the selection', async ({ page }) => {
    await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=juno');
    await card(page).getByRole('button', { name: 'Quitar la selección' }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(ring(page)).toHaveCount(0);
    // The 3D camera stays where it was: the address still says what it centres on.
    await expect(page).toHaveURL(/focus=juno/);
  });

  test('keeps the story behind “More” on a phone', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'Phones only: a desktop shows it all');
    await page.goto('./?view=2d&t=2026-11-23T12:00Z&focus=juno');
    const story = card(page).getByText('Orbita Júpiter desde 2016', { exact: false });
    await expect(story).toBeHidden();
    await card(page).getByRole('button', { name: 'Más sobre Juno' }).click();
    await expect(story).toBeVisible();
    await expect(card(page).getByRole('link', { name: /science\.nasa\.gov/ })).toBeVisible();
  });
});
