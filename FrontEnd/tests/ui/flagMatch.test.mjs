import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function checkFlagMatchSpam(harness, width) {
  const { browser, origin, distDir, translations, interceptNetwork, saveFailureScreenshot } = harness;
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'en' });
  const page = await context.newPage();
  try {
    await interceptNetwork(context);
    const countries = JSON.parse(await fs.readFile(path.join(distDir, 'countries-full.json'), 'utf8'));
    let fixtureCodes = ['FR', 'DE', 'ES'];
    await context.route('**/countries-full.json*', (route) =>
      route.fulfill({ json: countries.filter((country) => fixtureCodes.includes(country.cca2)) })
    );
    await page.goto(`${origin}/en/game/flags/world`);
    await page.getByText('1/3', { exact: true }).waitFor();
    await page.locator('[data-country="France"]').waitFor();
    await page.getByRole('button', { name: translations.en.gameHUD.showName, exact: true }).click();
    const flag = page.getByAltText(translations.en.gameHUD.flagToMatchAlt);
    const target = (await page.locator('.name-panel').textContent()).trim();
    const before = await flag.getAttribute('src');
    const wrong = target === 'France' ? 'Germany' : 'France';
    const hint = await page.evaluate(
      ({ target, wrong }) => {
        const click = (name) =>
          document.querySelector(`[data-country="${name}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 180, clientY: 260 }));
        click(target);
        for (let i = 0; i < 30; i++) click(wrong);
        const indicator = document.querySelector('.flag-click-cooldown');
        return { animations: indicator.getAnimations().length, left: indicator.style.left, top: indicator.style.top };
      },
      { target, wrong }
    );
    await page.waitForFunction(
      ({ alt, before }) => document.querySelector(`img[alt="${alt}"]`)?.getAttribute('src') !== before,
      { alt: translations.en.gameHUD.flagToMatchAlt, before },
      { timeout: 1500 }
    );
    assert.equal(await page.locator(`[data-country="${target}"]`).evaluate((el) => el.style.fill), 'rgb(16, 185, 129)');
    assert.deepEqual(hint, { animations: 1, left: '180px', top: '260px' }, 'Blocked clicks should show one clock at the click position');

    const nextTarget = (await page.locator('.name-panel').textContent()).trim();
    const wrongNext = ['France', 'Germany', 'Spain'].find((name) => name !== target && name !== nextTarget);
    const nextFlag = await flag.getAttribute('src');
    await page.evaluate(
      ({ nextTarget, wrongNext }) => {
        for (const name of [wrongNext, nextTarget])
          document.querySelector(`[data-country="${name}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 200, clientY: 280 }));
      },
      { nextTarget, wrongNext }
    );
    assert.equal(await flag.getAttribute('src'), nextFlag);
    assert.notEqual(await page.locator(`[data-country="${nextTarget}"]`).evaluate((el) => el.style.fill), 'rgb(16, 185, 129)');
    await page.waitForTimeout(275);
    await page.locator(`[data-country="${nextTarget}"]`).dispatchEvent('click');
    await page.getByRole('button', { name: translations.en.gameHUD.skip, exact: true }).dispatchEvent('click');
    await page.waitForFunction(
      ({ alt, before }) => document.querySelector(`img[alt="${alt}"]`)?.getAttribute('src') !== before,
      { alt: translations.en.gameHUD.flagToMatchAlt, before: nextFlag },
      { timeout: 1500 }
    );
    assert.equal(await page.locator(`[data-country="${nextTarget}"]`).evaluate((el) => el.style.fill), 'rgb(16, 185, 129)');
    await page.getByRole('button', { name: translations.en.gameHUD.skip, exact: true }).evaluate((button) => {
      for (let i = 0; i < 20; i++) button.click();
    });
    const newGame = page.getByRole('button', { name: `🎮 ${translations.en.gameHUD.newGame}`, exact: true });
    await newGame.waitFor();
    assert.equal(await page.locator('[data-country]').evaluateAll((elements) => elements.filter((el) => el.style.fill === 'rgb(16, 185, 129)').length), 2);
    await newGame.click();
    await page.evaluate(() => {
      const name = document.querySelector('.name-panel').textContent.trim();
      document.querySelector(`[data-country="${name}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
      history.pushState({}, '', '/en/game/flags/europe');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.waitForTimeout(450);
    assert.equal(await page.locator('[data-country]').evaluateAll((elements) => elements.filter((el) => el.style.fill === 'rgb(16, 185, 129)').length), 0);
    for (let i = 0; i < 3; i++) {
      const previous = await flag.getAttribute('src');
      await page.evaluate(() => {
        const name = document.querySelector('.name-panel').textContent.trim();
        const correct = document.querySelector(`[data-country="${name}"]`);
        correct.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        for (let j = 0; j < 20; j++) correct.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      if (i < 2)
        await page.waitForFunction(
          ({ alt, before }) => document.querySelector(`img[alt="${alt}"]`)?.getAttribute('src') !== before,
          { alt: translations.en.gameHUD.flagToMatchAlt, before: previous },
          { timeout: 1500 }
        );
      else await page.locator('.win-animation-overlay').waitFor();
    }

    fixtureCodes = ['MT'];
    await page.goto(`${origin}/en/game/flags/world`);
    await page.getByText('1/1', { exact: true }).waitFor();
    await page.getByAltText(translations.en.gameHUD.flagToMatchAlt).waitFor();
    await page.locator('circle[data-country="Malta"]').evaluate((marker) => {
      for (let i = 0; i < 20; i++) marker.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 200, clientY: 280 }));
    });
    await page.locator('.win-animation-overlay').waitFor();

    fixtureCodes = ['FR', 'DE', 'ES'];
    await page.goto(`${origin}/cs/game/flags/world`);
    await page.getByText('1/3', { exact: true }).waitFor();
    const csSkip = page.getByRole('button', { name: translations.cs.gameHUD.skip, exact: true });
    for (let i = 0; i < 3; i++) {
      await csSkip.click();
      if (i < 2) await page.getByText(`${i + 2}/3`, { exact: true }).waitFor();
      else await page.getByRole('button', { name: `🎮 ${translations.cs.gameHUD.newGame}`, exact: true }).waitFor();
    }
    const csSkippedFills = await page
      .locator('[data-country="France"], [data-country="Germany"], [data-country="Spain"]')
      .evaluateAll((elements) => elements.map((el) => el.style.fill));
    assert.deepEqual(csSkippedFills, ['rgb(255, 140, 0)', 'rgb(255, 140, 0)', 'rgb(255, 140, 0)'], 'All skipped countries must turn orange in Czech mode');
    console.log(`[flag-match] PASS ${width}px spam, cooldown, clock, skip, localized skip fill, region reset, victory and island marker`);
  } catch (error) {
    await saveFailureScreenshot(page, `flag-match-${width}.png`);
    throw new Error(`flag-match/${width}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}

export async function checkFlagMatchHud(harness) {
  const { browser, origin, translations, interceptNetwork, saveFailureScreenshot } = harness;
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en' });
  const page = await context.newPage();
  try {
    await interceptNetwork(context);
    await page.goto(`${origin}/en/game/flags/world`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-hud-card]').waitFor({ state: 'visible' });
    const skipButton = page.locator('[data-hud-card]').getByRole('button', { name: translations.en.gameHUD.skip, exact: true });
    await skipButton.waitFor({ state: 'visible' });

    const measurements = await page.evaluate(
      ({ skipText }) => {
        const card = document.querySelector('[data-hud-card]');
        const skipBtn = Array.from(card.querySelectorAll('button')).find((b) => b.textContent?.trim() === skipText);
        const skipRect = skipBtn.getBoundingClientRect();
        const skipFontSize = parseFloat(getComputedStyle(skipBtn).fontSize);
        const scoreBadge = card.querySelector('[style*="rgba(59, 130, 246"]');
        const scoreFontSize = scoreBadge ? parseFloat(getComputedStyle(scoreBadge).fontSize) : null;
        const counterBadge = card.querySelector('[style*="rgba(255, 255, 255, 0.08)"]');
        const counterFontSize = counterBadge ? parseFloat(getComputedStyle(counterBadge).fontSize) : null;
        return { skipHeight: skipRect.height, skipFontSize, scoreFontSize, counterFontSize };
      },
      { skipText: translations.en.gameHUD.skip }
    );

    assert(Math.abs(measurements.skipHeight - 41) <= 2, `Flag Match Skip button height should be ~41px, got ${measurements.skipHeight}px`);
    assert(Math.abs(measurements.skipFontSize - 15) <= 0.6, `Flag Match Skip button font size should be 15px, got ${measurements.skipFontSize}px`);
    if (measurements.scoreFontSize !== null) {
      assert(Math.abs(measurements.scoreFontSize - 15) <= 0.6, `Flag Match Score badge font size should be 15px, got ${measurements.scoreFontSize}px`);
    }
    console.log('[flag-match-hud] PASS 1920x1080 original controls font size 15px and skip height ~41px');
  } catch (error) {
    await saveFailureScreenshot(page, 'flag-match-hud-1920x1080.png');
    throw new Error(`flag-match-hud/1920x1080: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
