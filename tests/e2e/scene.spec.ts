import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseTool, zoomBy } from './tools.ts';

// The default headless Chromium offers WebGPU but can't show its frames, so the phone
// and desktop projects force the WebGL 2 fallback (as gravitas does). The `webgpu`
// project uses a Chromium that can (see playwright.config.ts) and must get WebGPU.
// WebKit has no WebGPU here: it gets `auto` and must fall back by itself.
const FORCE_WEBGL = ['phone', 'desktop'];
function sceneAddress(project: string, extra = '') {
  const backend = FORCE_WEBGL.includes(project) ? '&backend=webgl2' : '';
  return `./?t=2026-11-23T12:00Z${backend}${extra}`;
}

/** Errors on the page, apart from the GPU stall that screenshots themselves cause. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/**
 * How long to wait for pixels to show. Software WebGL draws a frame or two a second on a
 * busy machine, and each check takes a screenshot; these tests are about what's drawn,
 * not how fast.
 */
const PIXELS_MS = 20_000;

// A scene test waits up to 20 s for the canvas, then up to 20 s for pixels, sometimes
// twice: past Playwright's 30 s budget whenever software rendering is slow. Each gets
// a minute; a real failure still fails, only later.
test.describe.configure({ timeout: 60_000 });

/**
 * Where the focus is drawn, in CSS px: the middle of the room the floating controls leave
 * (`--hud-top` and `--hud-bottom`), as the scene centres it.
 */
async function viewMiddle(page: Page): Promise<{ x: number; y: number }> {
  const box = (await page.locator('canvas[data-backend]').boundingBox())!;
  const shift = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const hud = (edge: string) => parseFloat(style.getPropertyValue(`--hud-${edge}`)) || 0;
    return Math.round((hud('bottom') - hud('top')) / 2);
  });
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 - shift };
}

/** How many pixels near the middle of the view look like `kind`. */
async function countMiddlePixels(page: Page, kind: 'sun' | 'neptune'): Promise<number> {
  const middle = await viewMiddle(page);
  const png = await page.screenshot({
    clip: { x: middle.x - 30, y: middle.y - 30, width: 60, height: 60 },
  });
  return page.evaluate(
    async ({ data, kind }) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob(),
      );
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      const { data: rgba } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      let count = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
        if (kind === 'sun' ? r > 200 && g > 90 && b < 120 : b > 90 && b > r + 30) count++;
      }
      return count;
    },
    { data: png.toString('base64'), kind },
  );
}

/** How many pixels on the whole canvas are lit blue (Earth's oceans, up close), in CSS px. */
async function countBluePixels(page: Page): Promise<number> {
  const box = (await page.locator('canvas[data-backend]').boundingBox())!;
  const png = await page.screenshot({ scale: 'css', clip: box });
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${data}`)).blob(),
    );
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data: rgba } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let count = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 2]! > 90 && rgba[i + 2]! > rgba[i]! + 30) count++;
    }
    return count;
  }, png.toString('base64'));
}

test('shows the Sun and the planets in 3D', async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  await page.goto(sceneAddress(testInfo.project.name));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  const expected = { webgpu: ['webgpu'], iphone: ['webgl2'] }[testInfo.project.name] ?? ['webgl2'];
  expect(expected).toContain(await canvas.getAttribute('data-backend'));
  await expect(canvas).toHaveAttribute('aria-label', /Sol y los planetas|Sun and the planets/);
  // The Sun, 12 px across at the least, sits in the middle.
  await expect
    .poll(() => countMiddlePixels(page, 'sun'), { timeout: PIXELS_MS })
    .toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('looks at Neptune up close without losing it (floating origin)', async ({
  page,
}, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name, '&focus=neptune'));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() => countMiddlePixels(page, 'neptune'), { timeout: PIXELS_MS })
    .toBeGreaterThan(200);
});

test('flies to what you pick, and picks what you tap', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  // The Sun sits in the middle at first: tapping there selects it.
  const middle = await viewMiddle(page);
  await page.mouse.click(middle.x, middle.y);
  await expect(page).toHaveURL(/focus=sun/);

  await page.getByRole('button', { name: /Find another|Buscar otro/ }).click();
  await page.keyboard.type('neptun');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=neptune/);
  await expect(page.locator('[data-label="neptune"]')).toHaveCSS('font-weight', '600');
  await expect
    .poll(() => countMiddlePixels(page, 'neptune'), { timeout: PIXELS_MS })
    .toBeGreaterThan(200);
});

test('opens in 3D, and looks from straight above and back', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('solar-map')).toBeHidden();
  const above = page.getByRole('button', { name: /View from above|Ver desde arriba/ });
  await expect(above).toHaveAttribute('aria-pressed', 'false');
  await above.click();
  // Pressed once the camera has flown up there, and again not once it has come back down.
  await expect(above).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
  await above.click();
  await expect(above).toHaveAttribute('aria-pressed', 'false', { timeout: 15_000 });
});

test('leaves zooming to a pinch on a touch screen', async ({ page }, testInfo) => {
  test.skip(!['phone', 'iphone'].includes(testInfo.project.name), 'Touch screens only');
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(
    page.getByRole('button', { name: /Back to the solar system|Volver al/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Zoom in|Acercar/ })).toBeHidden();
});

test('shows the map instead when the address asks for it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'webgpu', 'The map is the same on every backend');
  await page.goto('./?t=2026-11-23T12:00Z&view=2d');
  await expect(page.locator('solar-map [data-body="earth"]')).toBeAttached();
  await expect(page.locator('canvas[data-backend]')).toHaveCount(0);
  await expect(page).toHaveURL(/view=2d/);
});

test('draws a projected path dashed, without errors', async ({ page }, testInfo) => {
  const errors = collectErrors(page);
  // Juno in 2030, two years past its data: coasting round Jupiter (ADR 0022).
  await page.goto(
    sceneAddress(testInfo.project.name, '&focus=juno').replace('2026-11-23', '2030-01-15'),
  );
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('object-card')).toContainText(/Projected|Proyectada/i, {
    timeout: 20_000,
  });
  await zoomBy(page, 2 ** -12);
  await expect(page.locator('[data-label="juno"]')).toHaveCSS('visibility', 'visible', {
    timeout: 20_000,
  });
  expect(errors).toEqual([]);
});

test.describe('without the 3D code', () => {
  // The failure makes the page reload once (ADR 0018), and the reloaded page could
  // otherwise get the code from the service worker's precache.
  test.use({ serviceWorkers: 'block' });

  test('stays on the map, and says why, when 3D can’t start', async ({ page }) => {
    // The 3D code fails to load, as on a device or network that can't get it.
    await page.route(/solar-scene.*\.js$/, (route) => route.abort());
    await page.goto('./?t=2026-11-23T12:00Z');
    await expect(page.getByRole('status')).toContainText(/vista 3D|3D view/);
    await expect(page.locator('solar-map')).toBeVisible();
  });
});

test.describe('in a Spanish browser', () => {
  test.use({ locale: 'es-AR' });

  test('names the planets and the spacecraft, in the visitor’s language', async ({
    page,
  }, testInfo) => {
    await page.goto(sceneAddress(testInfo.project.name));
    await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
    const label = (id: string) => page.locator(`[data-label="${id}"]`);
    // Europa Clipper is about to fly past Earth: both must be named, apart.
    await expect(label('europa-clipper')).toHaveText('Europa Clipper');
    await expect(label('europa-clipper')).toHaveCSS('visibility', 'visible');
    await expect(label('earth')).toHaveText('Tierra');
    await expect(label('earth')).toHaveCSS('visibility', 'visible');
    const [clipper, earth] = [
      (await label('europa-clipper').boundingBox())!,
      (await label('earth').boundingBox())!,
    ];
    const apart =
      clipper.x >= earth.x + earth.width ||
      earth.x >= clipper.x + clipper.width ||
      clipper.y >= earth.y + earth.height ||
      earth.y >= clipper.y + clipper.height;
    expect(apart).toBe(true);

    await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en');
    await expect(label('earth')).toHaveText('Earth');
  });
});

test('shows true sizes on request, keeping the spacecraft marked', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await chooseTool(page, /True sizes|Tamaños reales/);
  await expect(page.getByRole('status')).toHaveText(/True sizes|Tamaños reales/);
  // The planets shrink below a pixel; their names and the spacecraft's stay.
  await expect(page.locator('[data-label="europa-clipper"]')).toHaveCSS('visibility', 'visible');
});

test('zooms from the tool column, with a mouse', async ({ page }, testInfo) => {
  test.skip(['phone', 'iphone'].includes(testInfo.project.name), 'A phone pinches instead');
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  // Venus: no spacecraft beside it to take its label's place (James Webb sits by Earth).
  // A hidden label keeps its last place, so only a visible one is measured. One call:
  // software WebGL draws a few frames a second, and each call waits for one.
  const apart = () =>
    page.evaluate(() => {
      const [sun, venus] = ['sun', 'venus'].map((id) =>
        document.querySelector(`[data-label="${id}"]`),
      );
      // The labels appear with the 3D view's first frames: until then, not yet.
      if (!sun || !venus || getComputedStyle(venus).visibility !== 'visible') return -1;
      const [a, b] = [sun.getBoundingClientRect(), venus.getBoundingClientRect()];
      return Math.hypot(b.x - a.x, b.y - a.y);
    });
  await expect.poll(apart).toBeGreaterThan(0);
  const start = await apart();
  // Half the distance to the Sun: Venus looks farther from it (by perspective, not
  // exactly twice).
  await page.getByRole('button', { name: /Zoom in|Acercar/ }).click();
  await expect.poll(apart).toBeGreaterThan(start * 1.3);
  await page.getByRole('button', { name: /Zoom out|Alejar/ }).click();
  await expect.poll(apart).toBeLessThan(start * 1.2);
});

test('keeps the view when the card closes, and goes home on request', async ({
  page,
}, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name, '&focus=neptune'));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  const neptune = page.locator('[data-label="neptune"]');
  await expect(neptune).toHaveCSS('visibility', 'visible', { timeout: 20_000 });
  const canvas = (await page.locator('canvas[data-backend]').boundingBox())!;
  const fromMiddle = async () => {
    const box = (await neptune.boundingBox())!;
    return Math.hypot(
      box.x - (canvas.x + canvas.width / 2),
      box.y + box.height / 2 - (canvas.y + canvas.height / 2),
    );
  };
  const before = await fromMiddle();
  // Closing the card clears the selection, not the view (ADR 0019).
  await page
    .locator('object-card')
    .getByRole('button', { name: /Clear|Quitar/ })
    .click();
  await expect(page.locator('object-card')).toHaveCount(0);
  await expect(neptune).toHaveCSS('font-weight', '400');
  await expect(page).toHaveURL(/focus=neptune/);
  expect(Math.abs((await fromMiddle()) - before)).toBeLessThan(4);
  await expect
    .poll(() => countMiddlePixels(page, 'neptune'), { timeout: PIXELS_MS })
    .toBeGreaterThan(200);

  // Home: back to the Sun's overview.
  await page
    .getByRole('button', { name: /Back to the solar system|Volver al sistema solar/ })
    .click();
  await expect(page).not.toHaveURL(/focus=/);
  await expect
    .poll(() => countMiddlePixels(page, 'sun'), { timeout: PIXELS_MS })
    .toBeGreaterThan(100);
});

test('does nothing when you tap empty space', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name, '&focus=neptune'));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-label="neptune"]')).toHaveCSS('visibility', 'visible', {
    timeout: 20_000,
  });
  const address = page.url();
  const canvas = (await page.locator('canvas[data-backend]').boundingBox())!;
  // Near the bottom left corner, above the time dock: nothing drawn there up close.
  await page.mouse.click(canvas.x + 20, canvas.y + canvas.height * 0.7);
  await page.waitForTimeout(500);
  expect(page.url()).toBe(address);
  await expect(page.locator('object-card')).toHaveCount(1);
  await expect
    .poll(() => countMiddlePixels(page, 'neptune'), { timeout: PIXELS_MS })
    .toBeGreaterThan(200);
});

test('goes straight to a spacecraft’s model, and pinches out to its neighbourhood', async ({
  page,
}, testInfo) => {
  // Twelve zoom steps and the unfold add up past a minute in a phone's software rendering.
  test.slow();
  await page.goto(sceneAddress(testInfo.project.name, '&focus=psyche'));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  const card = page.locator('object-card');
  // Selected, it's there up close (step 9.4), its label steps aside, and the card folds out
  // of its way (on a phone it would cover the spacecraft and the tool column).
  await expect(canvas).toHaveAttribute('data-model', 'psyche', { timeout: 15_000 });
  await expect(page.locator('[data-label="psyche"]')).toHaveCSS('visibility', 'hidden');
  const unfold = card.getByRole('button', { name: /Open the card|Abrir la ficha/ });
  await expect(unfold).toContainText('Psyche');
  // Zooming out (a pinch, the wheel, the tool column) leaves the model for the marker.
  await zoomBy(page, 2 ** -12);
  await expect(canvas).not.toHaveAttribute('data-model', /.+/, { timeout: 15_000 });
  await expect(page).toHaveURL(/focus=psyche/);
  // Unfolded, the card is all there, model credit and facts.
  await unfold.click();
  await expect(card).toContainText(/Simplified 3D model, made for Apsis|Modelo 3D simplificado/);
  await expect(card.getByText(/From the Sun|Distancia al Sol/)).toBeVisible();
});

test('leaves a spacecraft’s model behind when it flies to another', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name, '&focus=psyche'));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(canvas).toHaveAttribute('data-model', 'psyche', { timeout: 15_000 });
  await page.getByRole('button', { name: /Find another|Buscar otro/ }).click();
  await page.keyboard.type('juno');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=juno/);
  await expect(canvas).toHaveAttribute('data-model', 'juno', { timeout: 15_000 });
  // Psyche's model stays with Psyche, out of sight: only Juno's is drawn.
  await expect(canvas).toHaveAttribute('data-models', 'juno');
});

test('names a spacecraft’s parts in its close-up, and tells what each does', async ({
  page,
}, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name, '&focus=juno'));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(canvas).toHaveAttribute('data-model', 'juno', { timeout: 15_000 });
  // Its parts are buttons over the model (step 11.2), once the camera has arrived.
  const antenna = page.getByRole('button', {
    name: /^(High-gain antenna|Antena de alta ganancia)$/,
  });
  await expect(antenna).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: /^(Magnetometer|Magnetómetro)$/ })).toBeVisible();
  // A tap tells what it does on this mission; Escape closes it…
  const note = page.locator('#part-note-high-gain-antenna');
  await antenna.click();
  await expect(note).toBeVisible();
  await expect(note).toContainText(/2[.,]5 m/);
  await page.keyboard.press('Escape');
  await expect(note).toBeHidden();
  // …and so does a tap elsewhere.
  await antenna.click();
  await expect(note).toBeVisible();
  await canvas.click({ position: { x: 20, y: 150 } });
  await expect(note).toBeHidden();
  // Leaving the close-up takes the labels with it.
  await zoomBy(page, 2 ** -12);
  await expect(canvas).not.toHaveAttribute('data-model', /.+/, { timeout: 15_000 });
  await expect(antenna).toBeHidden();
});

test.describe('with its data held back', () => {
  // Requests a service worker makes don't reach page.route: without one, they all do.
  test.use({ serviceWorkers: 'block' });

  test('goes to a spacecraft when 3D starts before its data', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'webgpu', 'Start-up is the same on every backend');
    // The positions come in only once 3D has started and drawn for a moment. Until v0.7.5
    // the flight to Juno was worked out from the Sun's position meanwhile, and the camera
    // ended up 0.05 AU above Juno.
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/data\/(live|archive)\//, async (route) => {
      await released;
      await route.continue();
    });
    await page.goto(sceneAddress(testInfo.project.name, '&focus=juno'));
    await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
    // Software WebGL takes a while over its first frames.
    await page.waitForTimeout(3_000);
    release();
    // Once its position is in and the camera has got there (the card's numbers say it has;
    // the card folded itself for the close-up)…
    const card = page.locator('object-card');
    await card.getByRole('button', { name: /Open the card|Abrir la ficha/ }).click();
    await expect(card).toContainText(/From the Sun|Distancia al Sol/, {
      timeout: 20_000,
    });
    // …it's at Juno, up close (step 9.4).
    await expect(page.locator('canvas[data-backend]')).toHaveAttribute('data-model', 'juno', {
      timeout: 20_000,
    });
  });
});

test('draws the Milky Way behind everything', async ({ page }, testInfo) => {
  await page.goto(sceneAddress(testInfo.project.name));
  await expect(page.locator('canvas[data-backend]')).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() =>
      page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .some((entry) => entry.name.endsWith('/textures/2k_stars_milky_way.jpg')),
      ),
    )
    .toBe(true);
});

/** A satellite's CelesTrak epoch, from the data the build fetched (ADR 0016), as UTC ms. */
function satelliteEpoch(id: string): number {
  const index = JSON.parse(
    readFileSync(new URL('../../public/data/index.json', import.meta.url), 'utf8'),
  ) as { bodies: { id: string; satellite?: { EPOCH: string } }[] };
  return Date.parse(`${index.bodies.find((body) => body.id === id)!.satellite!.EPOCH}Z`);
}

/** Drags the time bar's slider to an instant (UTC ms). */
async function seek(page: Page, instantMs: number) {
  await page
    .locator('time-slider')
    .getByRole('slider', { name: /Date shown|Fecha mostrada/ })
    .evaluate((input: HTMLInputElement, value) => {
      input.value = String(value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, instantMs);
}

const DAY_MS = 86_400_000;

test('holds the view on Earth while a satellite has no position, and comes back', async ({
  page,
}, testInfo) => {
  // Whole-canvas screenshots and a model, in software rendering: slow, not stuck.
  test.setTimeout(120_000);
  // Picked on another date, time goes to Hubble's data; its card folds itself out of the way.
  await page.goto(sceneAddress(testInfo.project.name, '&focus=hubble'));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(
    page.locator('object-card').getByRole('button', { name: /Open the card|Abrir la ficha/ }),
  ).toBeVisible();
  const earthInView = () =>
    expect.poll(() => countBluePixels(page), { timeout: PIXELS_MS }).toBeGreaterThan(2_000);
  await earthInView();
  await expect(canvas).not.toHaveAttribute('data-held', /.*/);
  // Ten days on, its orbit is no longer computed: Hubble goes, and the view holds beside
  // Earth (until v0.7.5 it fell back to the Sun, from inside it, and Earth was gone).
  await seek(page, satelliteEpoch('hubble') + 10 * DAY_MS);
  await expect(canvas).toHaveAttribute('data-held', 'hubble');
  await expect(page.locator('[data-label="hubble"]')).toHaveCSS('visibility', 'hidden');
  await earthInView();
  // Back within its data, the view follows it again.
  await seek(page, satelliteEpoch('hubble') + 3_600_000);
  await expect(canvas).not.toHaveAttribute('data-held', /.*/);
});

test('hides a spacecraft’s model while it has no position', async ({ page }, testInfo) => {
  // Whole-canvas screenshots and a model, in software rendering: slow, not stuck.
  test.setTimeout(120_000);
  await page.goto(sceneAddress(testInfo.project.name, '&focus=hubble'));
  const canvas = page.locator('canvas[data-backend]');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(canvas).toHaveAttribute('data-models', 'hubble', { timeout: 15_000 });
  await seek(page, satelliteEpoch('hubble') + 10 * DAY_MS);
  await expect(canvas).toHaveAttribute('data-models', '');
  // Nor does it stay where it was last drawn, beside the next focus (as it did until v0.7.5).
  await page.getByRole('button', { name: /Find another|Buscar otro/ }).click();
  await page.keyboard.type('juno');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/focus=juno/);
  await expect(page.locator('[data-label="hubble"]')).toHaveCSS('visibility', 'hidden');
  await expect(canvas).toHaveAttribute('data-models', '');
});
