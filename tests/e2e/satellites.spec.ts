import { expect, test } from '@playwright/test';
import { zoomBy } from './tools.ts';

test.use({ locale: 'es-AR' });

// Satellites around Earth come from the CelesTrak data the build fetched (ADR 0016),
// which holds for a few days around its date: these tests use the present.
const card = (page: import('@playwright/test').Page) => page.locator('object-card');
const row = (page: import('@playwright/test').Page, term: string) =>
  card(page).locator('dl > div', { hasText: term }).locator('dd');

test('shows the ISS around Earth, from CelesTrak, and says it is approximate', async ({ page }) => {
  await page.goto('./?view=2d&focus=iss');
  await expect(row(page, 'Altura sobre la Tierra')).toHaveText(/^4\d\d km$/);
  await expect(row(page, 'Velocidad respecto de la Tierra')).toHaveText(/^7,\d km\/s$/);
  await expect(row(page, 'Da una vuelta a la Tierra en')).toHaveText(/^1 h 3\d min$/);
  await expect(card(page)).toContainText('Órbita aproximada, calculada con datos de CelesTrak');
  // One level up: Earth.
  await expect(card(page).getByRole('button', { name: 'Tierra', exact: true })).toBeVisible();
});

test('brings the time to a satellite’s data when it is picked years away', async ({ page }) => {
  await page.goto('./?view=2d&t=2020-01-01T12:00Z&focus=hubble');
  await expect(row(page, 'Altura sobre la Tierra')).toHaveText(/^\d{3} km$/);
  await expect(page.locator('time-slider')).not.toContainText('2020');
});

test('keeps Earth in place while following the ISS at a day a second', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  // Two days before the data's epoch, paused: then playing for a few seconds stays within
  // the days it holds (`SATELLITE_DAYS`).
  const index = (await (await request.get('./data/index.json')).json()) as {
    bodies: { id: string; satellite?: { EPOCH: string } }[];
  };
  const epoch = Date.parse(`${index.bodies.find((body) => body.id === 'iss')!.satellite!.EPOCH}Z`);
  const t = new Date(epoch - 2 * 86_400_000).toISOString().slice(0, 16) + 'Z';
  const backend = ['phone', 'desktop'].includes(testInfo.project.name) ? '&backend=webgl2' : '';
  await page.goto(`./?focus=iss&t=${t}${backend}`);
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  // The card folds itself for the close-up (on a phone it would cover the tool column);
  // then out from the station's model (step 9.4) to where Earth is small beside it, so its
  // label sits right by it: about 130,000 km, nineteen halvings from 240 m.
  await expect(page.getByRole('button', { name: /Open the card|Abrir la ficha/ })).toBeVisible();
  await zoomBy(page, 2 ** -19);
  const earth = page.locator('[data-label="earth"]');
  await expect(earth).toHaveCSS('visibility', 'visible', { timeout: 20_000 });

  // A day a second: from the pause, real time, a minute, an hour, a day.
  const speed = page.getByRole('slider', { name: /^(Speed|Velocidad)$/ });
  for (let i = 0; i < 4; i++) await speed.press('ArrowRight');
  // Eight times over three seconds the station goes round Earth about 45 times: were the
  // camera fixed to the stars, Earth would be somewhere else round it each time, a
  // hundred px across. Turning with the pair, it stays put. Its label may still step to
  // the other side of it now and then, when a neighbour's takes its place: most of the
  // time it's in the same spot.
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(400);
    // A hidden label keeps its last place: only a visible one counts.
    const spot = await earth.evaluate((label) => {
      const box = label.getBoundingClientRect();
      const visible = getComputedStyle(label).visibility === 'visible';
      return visible ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
    });
    if (spot) spots.push(spot);
  }
  const together = (spot: { x: number; y: number }) =>
    spots.filter((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < 12).length;
  expect(Math.max(0, ...spots.map(together))).toBeGreaterThanOrEqual(5);
});
