import assert from 'node:assert/strict';

export async function checkLeaderboardStaticSnapshot(harness, language) {
  const { browser, origin, interceptNetwork } = harness;
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    await interceptNetwork(context);
    const page = await context.newPage();
    await page.goto(`${origin}/${language}/leaderboards?game=cards-match&period=all-time`);
    assert(await page.locator('.leaderboards-title').isVisible(), 'Prerender hid the whole leaderboard page');
    assert(!(await page.locator('.game-mode-selector').isVisible()), 'Prerender flashed its default game before reading the URL');
    assert(!(await page.locator('.leaderboards-grid').isVisible()), 'Prerender flashed its default period before reading the URL');
  } finally {
    await context.close();
  }
}

export async function checkLeaderboard(harness, language, width) {
  const { browser, origin, translations, interceptNetwork, saveFailureScreenshot } = harness;
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: language });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  try {
    await interceptNetwork(context, true);
    const url = `${origin}/${language}/leaderboards?game=cards-match&period=all-time&source=ui-test#ranking`;
    const modes = page.locator('.mode-btn');
    const periods = page.locator('.toggle-btn');
    const selection = async (gameIndex, periodIndex, displayLanguage = language) => {
      await page.locator('.game-mode-selector').waitFor({ state: 'visible' });
      await page.waitForFunction(
        ({ gameIndex, periodIndex }) => {
          const modes = [...document.querySelectorAll('.mode-btn')];
          const periods = [...document.querySelectorAll('.toggle-btn')];
          return (
            modes[gameIndex]?.getAttribute('aria-pressed') === 'true' &&
            (periodIndex === null ? periods.length === 0 : periods[periodIndex]?.getAttribute('aria-pressed') === 'true')
          );
        },
        { gameIndex, periodIndex }
      );
      assert.equal(await page.locator('.mode-btn.active').count(), 1);
      assert.equal(await modes.nth(gameIndex).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.toggle-btn.active').count(), periodIndex === null ? 0 : 1);
      const titleKey = ['flagMatch', 'cardsMatch', 'guessCountry'][gameIndex];
      assert.equal((await page.locator('.leaderboard-title').textContent()).trim(), translations[displayLanguage].leaderboard.titles[titleKey]);
    };
    const preserved = () => {
      const current = new URL(page.url());
      assert.equal(current.searchParams.get('source'), 'ui-test', 'Filter selection discarded another query parameter');
      assert.equal(current.hash, '#ranking', 'Filter selection discarded the URL hash');
      return current;
    };
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await selection(1, 1);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), `https://world-quiz.com/${language}/leaderboards`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await selection(1, 1);
    assert.equal(preserved().searchParams.get('period'), 'all-time');
    await periods.nth(0).click();
    await selection(1, 0);
    assert.equal(preserved().searchParams.has('period'), false);
    await modes.nth(0).click();
    await selection(0, 0);
    assert.equal(preserved().searchParams.has('game'), false);
    await page.goBack();
    await selection(1, 0);
    await page.goBack();
    await selection(1, 1);
    await page.goForward();
    await selection(1, 0);
    await modes.nth(2).click();
    await selection(2, null);
    assert.equal(preserved().searchParams.has('period'), false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await selection(2, null);
    await modes.nth(1).click();
    await selection(1, 0);
    await periods.nth(1).click();
    await modes.nth(2).click();
    await selection(2, null);
    assert.equal(preserved().searchParams.get('period'), 'all-time');
    await modes.nth(1).click();
    await selection(1, 1);
    await page.goto(`${origin}/${language}/leaderboards?period=all-time&source=ui-test#ranking`);
    await selection(0, 1);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await selection(0, 1);
    await page.goto(`${origin}/${language}/leaderboards?game=invalid&period=invalid&source=ui-test#ranking`);
    await selection(0, 0);
    preserved();
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await selection(1, 1);
    await page.waitForFunction(() => document.querySelector('.navbar-menu')?.getAttribute('data-auth-state') === 'guest');
    if (width < 1120) await page.locator('.hamburger-button').click();
    const nextLanguage = language === 'cs' ? 'de' : 'cs';
    const switcher = page.locator(width < 1120 ? '.mobile-menu .navbar-language-switcher' : '.navbar-menu .navbar-language-switcher');
    await switcher.getByRole('button', { name: nextLanguage === 'cs' ? 'CZ' : 'DE', exact: true }).click();
    await page.waitForURL((url) => url.pathname === `/${nextLanguage}/leaderboards`);
    await selection(1, 1, nextLanguage);
    assert.equal(preserved().searchParams.get('game'), 'cards-match');
    assert.equal(preserved().searchParams.get('period'), 'all-time');
    assert.deepEqual(pageErrors, [], 'Leaderboard navigation caused JavaScript errors');
    console.log(`[leaderboards] PASS ${language}/${width} (reload, history, filters, invalid URL, language)`);
  } catch (error) {
    await saveFailureScreenshot(page, `leaderboards-${language}-${width}.png`);
    throw new Error(`leaderboards/${language}/${width}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
