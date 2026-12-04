import assert from 'node:assert/strict';

export async function checkMapZoomControls(harness) {
  const { browser, origin, translations, interceptNetwork, saveFailureScreenshot } = harness;

  const readScale = async (page) =>
    page.evaluate(() => {
      const group = document.querySelector('g.rsm-zoomable-group');
      const transform = group?.getAttribute('transform') || '';
      const match = transform.match(/scale\(([^)]+)\)/);
      return match ? parseFloat(match[1]) : null;
    });

  const waitForScale = async (page, expected, tolerance, message) => {
    try {
      await page.waitForFunction(
        ({ expected, tolerance }) => {
          const group = document.querySelector('g.rsm-zoomable-group');
          const transform = group?.getAttribute('transform') || '';
          const match = transform.match(/scale\(([^)]+)\)/);
          const value = match ? parseFloat(match[1]) : NaN;
          return Number.isFinite(value) && Math.abs(value - expected) <= tolerance;
        },
        { expected, tolerance },
        { timeout: 2000 }
      );
    } catch {
      const actual = await readScale(page);
      assert.fail(`${message} (expected ~${expected}, got ${actual})`);
    }
  };

  // 1. Desktop laptop (fine hoverable pointer): controls visible, +/- works, limit keeps focus, trackpad pinch works.
  const desktopContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'cs' });
  const desktopPage = await desktopContext.newPage();
  const desktopErrors = [];
  desktopPage.on('pageerror', (error) => desktopErrors.push(error.message));
  try {
    await interceptNetwork(desktopContext);
    await desktopPage.goto(`${origin}/cs/map`, { waitUntil: 'domcontentloaded' });
    await desktopPage.locator('svg.rsm-svg').waitFor({ state: 'visible' });

    const controls = desktopPage.locator('.map-zoom-controls');
    const zoomIn = desktopPage.getByRole('button', { name: translations.cs.worldMap.zoomIn, exact: true });
    const zoomOut = desktopPage.getByRole('button', { name: translations.cs.worldMap.zoomOut, exact: true });
    await controls.waitFor({ state: 'visible' });
    await zoomIn.waitFor({ state: 'visible' });
    await zoomOut.waitFor({ state: 'visible' });

    const bounds = await desktopPage.evaluate(() => {
      const svgRect = document.querySelector('svg.rsm-svg').getBoundingClientRect();
      const ctrlRect = document.querySelector('.map-zoom-controls').getBoundingClientRect();
      const btnRects = [...document.querySelectorAll('.map-zoom-btn')].map((el) => el.getBoundingClientRect());
      return { svgRect, ctrlRect, btnRects };
    });
    assert(
      bounds.ctrlRect.right <= bounds.svgRect.right + 1 &&
        bounds.ctrlRect.bottom <= bounds.svgRect.bottom + 1 &&
        bounds.ctrlRect.left >= bounds.svgRect.left - 1,
      'Zoom controls must stay inside the map frame'
    );
    for (const btn of bounds.btnRects) {
      assert(btn.width >= 35.5 && btn.height >= 35.5, `Zoom button target should be >= 36px, got ${btn.width}x${btn.height}`);
    }

    await waitForScale(desktopPage, 1, 0.01, 'Initial WorldMap zoom should be 1');
    await zoomIn.click();
    await waitForScale(desktopPage, 1.6, 0.01, 'Zoom in should step from 1 to 1.6');
    await zoomOut.click();
    await waitForScale(desktopPage, 1, 0.01, 'Zoom out should step back to 1');
    await zoomOut.click();
    await waitForScale(desktopPage, 0.9, 0.01, 'Zoom out should clamp to minZoom 0.9');
    assert.equal(await zoomOut.getAttribute('aria-disabled'), 'true', 'Zoom out button should set aria-disabled at minZoom');
    assert.equal(
      await zoomOut.evaluate((el) => el === document.activeElement),
      true,
      'Zoom out button must retain focus when reaching minZoom'
    );

    const beforePinch = await readScale(desktopPage);
    await desktopPage.evaluate(() => {
      const target = document.querySelector('g.rsm-zoomable-group');
      const rect = document.querySelector('svg.rsm-svg').getBoundingClientRect();
      target.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -40,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        })
      );
    });
    await desktopPage.waitForFunction(
      (prev) => {
        const group = document.querySelector('g.rsm-zoomable-group');
        const match = (group?.getAttribute('transform') || '').match(/scale\(([^)]+)\)/);
        return match && parseFloat(match[1]) > prev + 0.1;
      },
      beforePinch,
      { timeout: 2000 }
    );

    await desktopPage.goto(`${origin}/en/game/flags/europe`, { waitUntil: 'domcontentloaded' });
    await desktopPage.locator('svg.rsm-svg').waitFor({ state: 'visible' });
    await waitForScale(desktopPage, 3.5, 0.01, 'Regional Flag Match Europe should start at zoom 3.5');
    await desktopPage.getByRole('button', { name: translations.en.worldMap.zoomIn, exact: true }).click();
    await waitForScale(desktopPage, 5.6, 0.05, 'Regional Flag Match zoom in should scale from 3.5 to 5.6');

    await desktopPage.goto(`${origin}/en/game/guess-country`, { waitUntil: 'domcontentloaded' });
    await desktopPage.locator('svg.rsm-svg').waitFor({ state: 'visible' });
    await desktopPage.getByRole('button', { name: translations.en.worldMap.zoomIn, exact: true }).click();
    await waitForScale(desktopPage, 1.6, 0.01, 'Guess the Country zoom in should step from 1 to 1.6');

    assert.deepEqual(desktopErrors, [], 'Desktop map zoom checks caused JavaScript errors');
  } catch (error) {
    await saveFailureScreenshot(desktopPage, 'map-zoom-desktop.png');
    throw new Error(`map-zoom/desktop: ${error.message}`, { cause: error });
  } finally {
    await desktopContext.close();
  }

  // 2. Touch tablet/mobile (coarse pointer, no hover): controls stay hidden even on wide tablet viewport.
  const touchContext = await browser.newContext({
    viewport: { width: 1024, height: 768 },
    isMobile: true,
    hasTouch: true,
    locale: 'en',
  });
  const touchPage = await touchContext.newPage();
  try {
    await interceptNetwork(touchContext);
    await touchPage.goto(`${origin}/en/map`, { waitUntil: 'domcontentloaded' });
    await touchPage.locator('svg.rsm-svg').waitFor({ state: 'visible' });
    const display = await touchPage.locator('.map-zoom-controls').evaluate((el) => getComputedStyle(el).display);
    assert.equal(display, 'none', `Zoom controls should stay hidden on touch devices, got display=${display}`);
    console.log('[map-zoom] PASS desktop +/- buttons, focus preservation, trackpad pinch, regional/guess modes, and touch hiding');
  } catch (error) {
    await saveFailureScreenshot(touchPage, 'map-zoom-touch.png');
    throw new Error(`map-zoom/touch: ${error.message}`, { cause: error });
  } finally {
    await touchContext.close();
  }
}
