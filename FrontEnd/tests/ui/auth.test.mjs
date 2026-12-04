import assert from 'node:assert/strict';
import { languages, widths } from '../helpers/testHarness.mjs';

export function inspectNavbar() {
  const nav = document.querySelector('.navbar');
  if (!nav || getComputedStyle(nav).position !== 'fixed') return null;
  const visible = (element) => {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.left < innerWidth &&
      rect.bottom > 0 &&
      rect.top < innerHeight &&
      element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    );
  };
  const rect = (element) => {
    if (!visible(element)) return null;
    const box = element.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom };
  };
  return {
    state: document.querySelector('.navbar-menu')?.getAttribute('data-auth-state'),
    guestLinks: [...document.querySelectorAll('.navbar a[href*="/auth"], .mobile-menu a[href*="/auth"]')].filter(visible).length,
    nav: rect(nav),
    links: rect(document.querySelector('.navbar-nav-links')),
    hamburger: visible(document.querySelector('.hamburger-button')),
    user: visible(document.querySelector('.navbar-user-button')),
    linkBounds: [...document.querySelectorAll('.navbar-nav-links .nav-link')].filter(visible).map(rect),
    overflow: document.documentElement.scrollWidth > innerWidth,
  };
}

function checkLayout(frame, width) {
  const desktop = width >= 1120;
  assert.equal(!!frame.links, desktop, `Wrong navigation for ${width}px viewport`);
  assert.equal(frame.hamburger, !desktop, `Wrong hamburger visibility at ${width}px`);
  assert(!frame.overflow, `Horizontal page overflow at ${width}px`);
  assert(frame.nav && Math.abs(frame.nav.height - 64) < 1, 'Navbar height changed');
  for (const bounds of frame.linkBounds) {
    assert(bounds.x >= -1 && bounds.right <= width + 1 && bounds.bottom <= frame.nav.bottom + 1, 'Navigation links overflow or wrap');
  }
}

export async function checkStaticPaint(harness, language, width) {
  const { browser, origin, interceptNetwork } = harness;
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 844 } });
  try {
    await interceptNetwork(context);
    const page = await context.newPage();
    await page.goto(`${origin}/${language}`, { waitUntil: 'load' });
    const frame = await page.evaluate(inspectNavbar);
    assert(frame, 'Prerendered navbar missing');
    checkLayout(frame, width);
    assert.equal(frame.state, 'pending', 'Prerender serialized a resolved auth state');
    assert.equal(frame.guestLinks, 0, 'Guest links visible before JavaScript/auth resolution');
    assert.equal(frame.user, false, 'Prerender serialized a personal profile');
    assert.equal(await page.locator('.navbar a[href*="/auth"], .mobile-menu a[href*="/auth"]').count(), 0, 'Prerender serialized guest controls');
  } finally {
    await context.close();
  }
}

async function checkSettings(harness, page, cdp) {
  const { translations } = harness;
  await page.locator('.navbar-user-button').click();
  await page.locator('.settings-page-card').waitFor();
  // Let the card's entry animation finish before measuring scroll repaints.
  await page.waitForTimeout(500);
  let layers = [];
  const onLayers = (event) => {
    layers = event.layers || [];
  };
  cdp.on('LayerTree.layerTreeDidChange', onLayers);
  await cdp.send('LayerTree.enable');
  try {
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.container-fluid.p-0' });
    const { node } = await cdp.send('DOM.describeNode', { nodeId });
    for (const mobile of [true, false]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: mobile ? 390 : 1440,
        height: 900,
        deviceScaleFactor: mobile ? 2 : 1,
        mobile,
      });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const rootPaintsBefore = layers.find((layer) => layer.backendNodeId === root.backendNodeId && layer.drawsContent)?.paintCount ?? 0;
      const scrolled = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const scroller = document.querySelector('.container-fluid.p-0');
            const distance = scroller.scrollHeight - scroller.clientHeight;
            let frame = 0;
            function step() {
              scroller.scrollTop = distance * (++frame / 30);
              if (frame < 30) requestAnimationFrame(step);
              else requestAnimationFrame(() => requestAnimationFrame(() => resolve(scroller.scrollTop)));
            }
            requestAnimationFrame(step);
          })
      );
      assert(scrolled > 100, 'Settings scroll regression did not exercise overflowing content');
      assert(
        layers.some((layer) => layer.backendNodeId === node.backendNodeId && layer.drawsContent),
        `Settings lost its composited scroll surface in ${mobile ? 'mobile' : 'desktop'} mode`
      );
      const rootPaintsAfter = layers.find((layer) => layer.backendNodeId === root.backendNodeId && layer.drawsContent)?.paintCount ?? 0;
      assert(rootPaintsAfter - rootPaintsBefore < 10, 'Scrolling settings repainted the root on most frames');
    }
    console.log('[settings] PASS composited scrolling before and after disabling mobile emulation');
  } finally {
    cdp.off('LayerTree.layerTreeDidChange', onLayers);
    await cdp.send('LayerTree.disable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...page.viewportSize(), deviceScaleFactor: 1, mobile: false });
  }

  const previousUrl = new URL(page.url());
  const nextLanguage = previousUrl.pathname.startsWith('/cs/') ? 'de' : 'cs';
  await page.locator('.settings-language-switcher').getByRole('button', { name: nextLanguage === 'cs' ? 'CZ' : 'DE', exact: true }).click();
  await page.waitForURL((url) => url.pathname === `/${nextLanguage}/settings`, { timeout: 5000 });
  await page.waitForFunction((language) => document.documentElement.lang === language, nextLanguage);
  assert.equal(await page.locator('.settings-header h2').textContent(), translations[nextLanguage].settings.title);
  assert.equal(new URL(page.url()).search, previousUrl.search);
  assert.equal(new URL(page.url()).hash, previousUrl.hash);
  console.log('[settings] PASS language and URL switch without waiting for Firestore');
}

export async function checkRestoration(harness, language, width, authenticated) {
  const { browser, origin, apiKey, fixtureUser, interceptNetwork, saveFailureScreenshot } = harness;
  const label = `${language}/${width}/${authenticated ? 'signed-in' : 'guest'}`;
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: language });
  let page;
  try {
    await interceptNetwork(context, true);
    page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    if (authenticated) {
      await page.goto(`${origin}/__auth-ui-seed`);
      await page.evaluate(
        ({ key, user }) => {
          localStorage.setItem(`firebase:authUser:${key}:[DEFAULT]`, JSON.stringify(user));
          localStorage.setItem(`profileFlag_${user.uid}`, 'cz');
        },
        { key: apiKey, user: fixtureUser }
      );
    }
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await context.addInitScript(`(() => {
      const inspect = ${inspectNavbar.toString()};
      window.__authUiFrames = [];
      let last = '';
      function sample() {
        const frame = inspect();
        const serialized = JSON.stringify(frame);
        if (frame && serialized !== last) window.__authUiFrames.push(frame);
        last = serialized;
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    })()`);
    for (const navigation of ['initial', 'uncached reload']) {
      if (navigation === 'initial') await page.goto(`${origin}/${language}`, { waitUntil: 'domcontentloaded' });
      else await page.reload({ waitUntil: 'domcontentloaded' });
      const expectedState = authenticated ? 'authenticated' : 'guest';
      await page.waitForFunction((state) => document.querySelector('.navbar-menu')?.getAttribute('data-auth-state') === state, expectedState);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const frames = await page.evaluate(() => window.__authUiFrames);
      assert(frames.some((frame) => frame.state === 'pending'), `${label}: no pending paint observed`);
      assert(frames.some((frame) => frame.state === expectedState), `${label}: final paint missing`);
      frames.forEach((frame) => {
        checkLayout(frame, width);
        if (authenticated || frame.state === 'pending') assert.equal(frame.guestLinks, 0, `${label}: guest UI flashed during ${navigation}`);
      });
      const desktopFrames = frames.filter((frame) => frame.links);
      if (desktopFrames.length) {
        const first = desktopFrames[0].links;
        assert(
          desktopFrames.every((frame) => Math.abs(frame.links.x - first.x) < 1 && Math.abs(frame.links.width - first.width) < 1),
          `${label}: navigation moved during ${navigation}`
        );
      }
      if (width < 1120) {
        await page.locator('.hamburger-button').click();
        assert.equal(await page.locator('.hamburger-button').getAttribute('aria-expanded'), 'true');
        await page.locator('.mobile-menu.open').waitFor({ state: 'visible' });
        const section = page.locator('.mobile-auth-section');
        assert.equal(await section.getAttribute('data-auth-state'), expectedState);
        assert.equal(await section.locator('a[href*="/auth"]').count(), authenticated ? 0 : 2);
        if (authenticated) await section.locator('.mobile-user-button').waitFor({ state: 'visible' });
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.hamburger-button').getAttribute('aria-expanded'), 'false');
        assert(await page.locator('.hamburger-button').evaluate((element) => element === document.activeElement), 'Escape did not return focus to the menu toggle');
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => ({
          inDrawer: !!document.activeElement?.closest('.mobile-menu'),
          active: document.activeElement?.outerHTML,
          drawerVisibility: getComputedStyle(document.querySelector('.mobile-menu')).visibility,
        }));
        assert(!focus.inDrawer, `Closed mobile links remain in the keyboard tab order: ${JSON.stringify(focus)}`);
      } else {
        assert.equal(await page.locator('.navbar-menu a[href*="/auth"]').count(), authenticated ? 0 : 2);
      }
    }
    if (authenticated) {
      if (language === languages[0] && width === Math.max(...widths) && width >= 1120) {
        await checkSettings(harness, page, cdp);
        await page.goto(`${origin}/${language}`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.querySelector('.navbar-menu')?.getAttribute('data-auth-state') === 'authenticated');
      }
      const beforeLogout = await page.evaluate(inspectNavbar);
      if (width < 1120) {
        await page.locator('.hamburger-button').click();
        await page.locator('.mobile-logout-button').click();
      } else {
        await page.locator('.navbar-menu > button.navbar-button').click();
      }
      await page.waitForFunction(() => document.querySelector('.navbar-menu')?.getAttribute('data-auth-state') === 'guest');
      const afterLogout = await page.evaluate(inspectNavbar);
      checkLayout(afterLogout, width);
      if (beforeLogout.links) assert(Math.abs(beforeLogout.links.x - afterLogout.links.x) < 1, 'Logout moved the navigation');
      if (width < 1120) assert.equal(await page.locator('.hamburger-button').getAttribute('aria-expanded'), 'false', 'Logout left the mobile menu open');
    }
    assert.deepEqual(pageErrors, [], `${label}: JavaScript errors`);
    console.log(`[auth-ui] PASS ${label} (initial + uncached reload)`);
  } catch (error) {
    await saveFailureScreenshot(page, `${language}-${width}-${authenticated ? 'signed-in' : 'guest'}.png`);
    throw new Error(`${label}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
