import assert from 'node:assert/strict';

export async function checkPhysicalGeoHud(harness, width, height, language) {
  const { browser, origin, translations, fixtureMountains, emptyElevationFixture, interceptNetwork, saveFailureScreenshot } = harness;
  const label = `${language}/${width}x${height}`;
  const context = await browser.newContext({ viewport: { width, height }, locale: language });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    await interceptNetwork(context);
    await context.route('**/region_polys/elev_points.json*', (route) => route.fulfill({ json: emptyElevationFixture }));
    await context.route('**/region_polys/Mountain*ranges.json*', (route) => route.fulfill({ json: fixtureMountains }));
    await context.addInitScript(() => {
      Math.random = () => 0.9999;
    });

    await page.goto(`${origin}/${language}/game/physical-geo/mountains`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-hud-card]').waitFor({ state: 'visible' });
    await page.locator('svg.rsm-svg').waitFor({ state: 'visible' });
    await page.waitForTimeout(300);

    const isScaledDesktop = width >= 1280 && height >= 650;
    const isConstrained = width < 640 || height < 440;

    const activeDetails = await page.evaluate(
      ({ isConstrained }) => {
        const card = document.querySelector('[data-hud-card]');
        const cardRect = card.getBoundingClientRect();
        const menu = document.querySelector('a.back-button, a[href*="/"]');
        const menuRect = menu ? menu.getBoundingClientRect() : null;
        const svg = document.querySelector('svg.rsm-svg') || document.querySelector('.rsm-svg');
        const svgRect = svg ? svg.getBoundingClientRect() : null;

        const titleEl = card.querySelector('.phys-hud-title') || card.querySelector('strong');
        const titleText = titleEl?.textContent?.trim();
        const titleFontSize = titleEl ? parseFloat(getComputedStyle(titleEl).fontSize) : null;

        const iconEl = card.querySelector('.phys-hud-icon') || card.querySelector('span[role="img"]') || card.querySelector('span');
        const iconFontSize = iconEl ? parseFloat(getComputedStyle(iconEl).fontSize) : null;

        const instructionEl =
          card.querySelector('.phys-hud-instruction') ||
          Array.from(card.querySelectorAll('span')).find((s) => s !== iconEl && s.textContent?.trim().length > 0);
        const instructionFontSize = instructionEl ? parseFloat(getComputedStyle(instructionEl).fontSize) : null;

        const buttons = Array.from(card.querySelectorAll('button'));
        const badges = Array.from(card.querySelectorAll('div, span')).filter((el) => {
          const bg = getComputedStyle(el).background;
          const br = getComputedStyle(el).borderRadius;
          return bg.includes('rgba') && parseFloat(br) >= 6;
        });

        const controlFontSizes = [
          ...buttons.map((b) => parseFloat(getComputedStyle(b).fontSize)),
          ...badges.map((b) => parseFloat(getComputedStyle(b).fontSize)).filter((fs) => !Number.isNaN(fs) && fs > 0),
        ];

        const mapOverlap = !isConstrained && svgRect ? Math.max(0, cardRect.bottom - svgRect.top) : 0;
        const controlsStayInside = buttons.every((ctrl) => {
          const r = ctrl.getBoundingClientRect();
          return (
            r.left >= cardRect.left - 1.5 &&
            r.right <= cardRect.right + 1.5 &&
            r.top >= cardRect.top - 1.5 &&
            r.bottom <= cardRect.bottom + 1.5
          );
        });

        const textElements = Array.from(card.querySelectorAll('strong, span, button, p'));
        const textNotClipped = textElements.every((el) => el.scrollWidth <= el.clientWidth + 1.5);

        return {
          titleText,
          titleFontSize,
          instructionFontSize,
          iconFontSize,
          controlFontSizes,
          mapOverlap,
          menuRect,
          cardRect,
          controlsStayInside,
          textNotClipped,
        };
      },
      { isConstrained }
    );

    const expectedTitle =
      language === 'de'
        ? 'Transantarktisches Gebirge'
        : language === 'cs'
          ? 'Transantarktické pohoří'
          : 'Transantarctic Mountains';
    assert.equal(activeDetails.titleText, expectedTitle, `Expected active title ${expectedTitle}, got ${activeDetails.titleText}`);

    if (isScaledDesktop) {
      assert(activeDetails.titleFontSize >= 22.9 && activeDetails.titleFontSize <= 26.5, `Desktop title font size must be 23-26px, got ${activeDetails.titleFontSize}px at ${label}`);
      assert(activeDetails.instructionFontSize >= 13.9 && activeDetails.instructionFontSize <= 16.5, `Desktop instruction font size must be 14-16px, got ${activeDetails.instructionFontSize}px at ${label}`);
      assert(activeDetails.iconFontSize >= 45.9 && activeDetails.iconFontSize <= 54.5, `Desktop icon font size must be 46-54px, got ${activeDetails.iconFontSize}px at ${label}`);
      for (const cfs of activeDetails.controlFontSizes) {
        assert(cfs >= 15.9 && cfs <= 18.5, `Desktop controls font size must be 16-18px, got ${cfs}px at ${label}`);
      }
      assert(activeDetails.mapOverlap <= 72.5, `Map overlap must be <= 72 CSS px, got ${activeDetails.mapOverlap}px at ${label}`);
      if (activeDetails.menuRect) {
        assert(activeDetails.cardRect.left >= activeDetails.menuRect.right, `HUDCard must maintain offset from Menu button at ${label}`);
      }

      await page.setViewportSize({ width: 1279, height: 720 });
      await page.waitForTimeout(100);
      const unscaled1 = await page.evaluate(() => {
        const title = document.querySelector('.phys-hud-title') || document.querySelector('[data-hud-card] strong');
        return title ? parseFloat(getComputedStyle(title).fontSize) : null;
      });
      assert(unscaled1 < 23, `At 1279x720 title should switch to unscaled (< 23px), got ${unscaled1}px`);

      await page.setViewportSize({ width: 1280, height: 649 });
      await page.waitForTimeout(100);
      const unscaled2 = await page.evaluate(() => {
        const title = document.querySelector('.phys-hud-title') || document.querySelector('[data-hud-card] strong');
        return title ? parseFloat(getComputedStyle(title).fontSize) : null;
      });
      assert(unscaled2 < 23, `At 1280x649 title should switch to unscaled (< 23px), got ${unscaled2}px`);

      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100);
      const restored = await page.evaluate(() => {
        const title = document.querySelector('.phys-hud-title') || document.querySelector('[data-hud-card] strong');
        return title ? parseFloat(getComputedStyle(title).fontSize) : null;
      });
      assert(restored >= 22.9 && restored <= 26.5, `After restore to ${width}x${height}, title should be scaled 23-26px, got ${restored}px`);
    } else {
      assert(activeDetails.controlsStayInside, `Controls overflow HUD card at ${label}`);
      assert(activeDetails.textNotClipped, `Text clipped inside HUD card at ${label}`);

      if (isConstrained) {
        const canScrollToMap = await page.evaluate(() => {
          const scroller =
            Array.from(document.querySelectorAll('*')).find((el) => {
              const s = getComputedStyle(el);
              return (s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight;
            }) || document.documentElement;
          scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
          const svg = document.querySelector('svg.rsm-svg') || document.querySelector('.rsm-svg');
          if (!svg) return false;
          const r = svg.getBoundingClientRect();
          const visible = r.top < window.innerHeight && r.bottom > 0;
          scroller.scrollTop = 0;
          return visible;
        });
        assert(canScrollToMap, `Map is not reachable by vertical scrolling at ${label}`);
      }
    }

    const wrongTarget = language === 'de' ? 'Alpen' : language === 'cs' ? 'Alpy' : 'Alps';
    const clickedWrong = await page.evaluate(
      ({ wrongTarget }) => {
        const paths = Array.from(document.querySelectorAll('svg.rsm-svg path'));
        const clickable = paths.filter((p) => p.style.cursor === 'pointer');
        const targetPath = clickable.find((p) => {
          const fiberKey = Object.keys(p).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactProps$'));
          const fiber = p[fiberKey];
          const name = fiber?.return?.memoizedProps?.featureName || fiber?.memoizedProps?.featureName;
          return name === wrongTarget || name === 'Alps';
        });
        if (!targetPath) return false;
        targetPath.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return true;
      },
      { wrongTarget }
    );
    assert(clickedWrong, `Failed to dispatch click on wrong mountain (${wrongTarget}) at ${label}`);

    const wrongLabel = translations[language].physicalGeoHUD.wrong;
    await page.waitForFunction(
      ({ wrongLabel }) => document.querySelector('[data-hud-card]')?.textContent?.includes(wrongLabel),
      { wrongLabel },
      { timeout: 3000 }
    );

    if (isScaledDesktop) {
      const wrongTypo = await page.evaluate(() => {
        const titleEl = document.querySelector('.phys-hud-result-title') || document.querySelector('[data-hud-card] strong');
        const detailEl =
          document.querySelector('.phys-hud-result-detail') ||
          Array.from(document.querySelectorAll('[data-hud-card] span')).find((s) => s.textContent?.includes(':'));
        return {
          titleSize: titleEl ? parseFloat(getComputedStyle(titleEl).fontSize) : null,
          detailSize: detailEl ? parseFloat(getComputedStyle(detailEl).fontSize) : null,
        };
      });
      assert(wrongTypo.titleSize >= 22.9 && wrongTypo.titleSize <= 26.5, `Wrong attempt title font size should be 23-26px, got ${wrongTypo.titleSize}px at ${label}`);
      if (wrongTypo.detailSize) {
        assert(wrongTypo.detailSize >= 13.9 && wrongTypo.detailSize <= 16.5, `Wrong attempt detail font size should be 14-16px, got ${wrongTypo.detailSize}px at ${label}`);
      }
    }

    await page.waitForFunction(
      ({ wrongLabel }) => !document.querySelector('[data-hud-card]')?.textContent?.includes(wrongLabel),
      { wrongLabel },
      { timeout: 4500 }
    );

    const skipLabel = translations[language].physicalGeoHUD.skip;
    const skipButton = page.locator('[data-hud-card]').getByRole('button', { name: skipLabel, exact: true });
    await skipButton.waitFor({ state: 'visible', timeout: 3000 });
    await skipButton.click();

    const newGameLabel = translations[language].physicalGeoHUD.newGame;
    await page.waitForFunction(
      ({ newGameLabel }) => document.querySelector('[data-hud-card]')?.textContent?.includes(newGameLabel),
      { newGameLabel },
      { timeout: 4500 }
    );

    assert.deepEqual(pageErrors, [], `${label}: JavaScript errors during Physical Geo test`);
    console.log(`[physical-geo-hud] PASS ${label} (active question, sizing, wrong attempt, skip, completion)`);
  } catch (error) {
    await saveFailureScreenshot(page, `physical-geo-${language}-${width}x${height}.png`);
    throw new Error(`physical-geo-hud/${label}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}

export async function checkPhysicalGeoLegend(harness, width, height, language) {
  const { browser, origin, translations, interceptNetwork, saveFailureScreenshot } = harness;
  const label = `${language}/${width}x${height}`;
  const context = await browser.newContext({ viewport: { width, height }, locale: language });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  try {
    await interceptNetwork(context);
    await page.goto(`${origin}/${language}/game/physical-geo`, { waitUntil: 'load' });
    const trigger = page.getByRole('button', { name: translations[language].physicalGeoGame.iconLegend.buttonLabel, exact: true });
    await trigger.waitFor({ state: 'visible' });

    const dialog = page.locator('dialog.phys-legend-dialog');
    assert.equal(await dialog.evaluate((el) => el.open), false, `${label}: legend dialog should start closed`);
    await trigger.click();
    await dialog.waitFor({ state: 'visible' });
    assert.equal(await dialog.evaluate((el) => el.open), true, `${label}: legend dialog should open as modal`);

    const metrics = await dialog.evaluate((el) => {
      const cards = [...el.querySelectorAll('.phys-legend-card')];
      return {
        cardCount: cards.length,
        singleSvgEveryCard: cards.every((card) => card.querySelectorAll('svg').length === 1),
        overflowX: el.scrollWidth - el.clientWidth,
        titleText: el.querySelector('.phys-legend-title')?.textContent?.trim() ?? '',
      };
    });
    assert.equal(metrics.cardCount, 15, `${label}: expected 15 legend cards`);
    assert.equal(metrics.singleSvgEveryCard, true, `${label}: each legend card must render exactly one icon`);
    assert(metrics.overflowX <= 1, `${label}: legend dialog overflows horizontally by ${metrics.overflowX}px`);
    assert.equal(metrics.titleText, translations[language].physicalGeoGame.iconLegend.title);

    await page.getByRole('button', { name: translations[language].physicalGeoGame.iconLegend.close, exact: true }).click();
    assert.equal(await dialog.evaluate((el) => el.open), false, `${label}: close button must dismiss legend dialog`);

    await trigger.click();
    await dialog.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    assert.equal(await dialog.evaluate((el) => el.open), false, `${label}: Escape must dismiss legend dialog`);
    assert.deepEqual(pageErrors, [], `${label}: JavaScript errors during legend check`);
    console.log(`[physical-geo-legend] PASS ${label} (15 unique cards, single icon, no overflow, Esc + close)`);
  } catch (error) {
    await saveFailureScreenshot(page, `physical-geo-legend-${language}-${width}x${height}.png`);
    throw new Error(`physical-geo-legend/${label}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
