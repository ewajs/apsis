import { expect, test, type Page } from '@playwright/test';

// The object card (ADR 0020): the Sun and the planets, for now.
test.use({ locale: 'es-AR' });

const card = (page: Page) => page.locator('object-card');
const row = (page: Page, term: string) =>
  card(page).locator('dl > div', { hasText: term }).locator('dd');

/** On a phone the rest of the card waits behind "Más sobre …". */
async function openStory(page: Page, name: string) {
  const more = card(page).getByRole('button', { name: `Más sobre ${name}` });
  if (await more.isVisible()) await more.click();
}

test('describes a planet: where it is, its facts, pictures and links', async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-29T12:00Z&focus=jupiter');
  await expect(card(page).getByRole('heading', { name: 'Júpiter' })).toBeVisible();
  await expect(row(page, 'Distancia al Sol')).toHaveText(/^5,\d\d UA$/);
  await openStory(page, 'Júpiter');
  await expect(card(page)).toContainText('El gigante');
  await expect(row(page, 'Radio medio')).toHaveText('69.911 km');
  await expect(row(page, 'Duración del día')).toHaveText('9 h 56 min');
  await expect(card(page).getByRole('list', { name: 'Imágenes' }).getByRole('img')).toHaveCount(3);
  // Wikipedia in the visitor's language only, and NASA's page.
  await expect(card(page).getByRole('link', { name: /es\.wikipedia\.org/ })).toBeVisible();
  await expect(card(page).getByRole('link', { name: /en\.wikipedia\.org/ })).toHaveCount(0);
  await expect(card(page).getByRole('link', { name: /science\.nasa\.gov/ })).toBeVisible();
});

test('lists what circles a planet now, each one a way there', async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-29T12:00Z&focus=jupiter');
  await openStory(page, 'Júpiter');
  const moons = card(page).getByRole('list', { name: 'Lunas' });
  // The Galilean moons, in order from Jupiter (Amalthea, nearer, too once the data has it).
  await expect(moons.getByRole('button')).toContainText(['Ío', 'Europa', 'Ganimedes', 'Calisto']);
  // Juno orbits Jupiter now; Galileo did until 2003.
  const craft = card(page).getByRole('list', { name: 'Naves en órbita' });
  await expect(craft.getByRole('button')).toHaveText(['Juno']);
  await moons.getByRole('button', { name: 'Ío' }).click();
  await expect(page).toHaveURL(/focus=io/);
  await expect(card(page).getByRole('heading', { name: 'Ío' })).toBeVisible();
  await expect(card(page)).toContainText('Luna de Júpiter');
});

test("lists the Sun's planets and small bodies, and has no level above it", async ({ page }) => {
  await page.goto('./?view=2d&t=2026-11-29T12:00Z&focus=sun');
  await expect(card(page).getByRole('heading', { name: 'Sol' })).toBeVisible();
  await expect(card(page)).toContainText('Nuestra estrella');
  await expect(card(page).getByRole('button', { name: 'Sistema solar' })).toHaveCount(0);
  await openStory(page, 'Sol');
  await expect(card(page).getByRole('list', { name: 'Planetas' }).getByRole('button')).toHaveCount(
    8,
  );
  await expect(card(page).getByRole('list', { name: 'Cuerpos menores' })).toContainText('Plutón');
  await card(page).getByRole('button', { name: 'Neptuno' }).click();
  await expect(page).toHaveURL(/focus=neptune/);
  await openStory(page, 'Neptuno');
  await expect(row(page, 'Descubrimiento')).toHaveText(/^23 sept? 1846 · Johann Galle/);
});

test.describe('in English', () => {
  test.use({ locale: 'en-GB' });

  test('speaks English, Wikipedia included', async ({ page }) => {
    await page.goto('./?view=2d&t=2026-11-29T12:00Z&focus=saturn');
    await expect(card(page).getByRole('heading', { name: 'Saturn' })).toBeVisible();
    const more = card(page).getByRole('button', { name: 'More about Saturn' });
    if (await more.isVisible()) await more.click();
    await expect(row(page, 'Length of year')).toHaveText('29.4 years');
    await expect(card(page).getByRole('link', { name: /en\.wikipedia\.org/ })).toBeVisible();
    await expect(card(page).getByRole('link', { name: /es\.wikipedia\.org/ })).toHaveCount(0);
  });
});
