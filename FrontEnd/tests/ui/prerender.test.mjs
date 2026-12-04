import assert from 'node:assert/strict';

export async function checkGamePrerenderNoFlash(harness) {
  const { browser, origin, interceptNetwork, saveFailureScreenshot } = harness;
  const hudRoutes = [
    { path: '/en/game/flags/world', kind: 'flag' },
    { path: '/en/game/physical-geo/mountains', kind: 'phys' },
  ];
  const allLightweightRoutes = [...hudRoutes.map((r) => r.path), '/en/map', '/en/game/guess-country'];

  // 1. Static HTML with JS disabled must keep SEO structure without baking a random flag/feature, 1280x720 SVG, or unused navbar logo preload.
  for (const routePath of allLightweightRoutes) {
    const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1920, height: 1080 } });
    try {
      await interceptNetwork(staticContext);
      const page = await staticContext.newPage();
      await page.goto(`${origin}${routePath}`, { waitUntil: 'load' });
      const audit = await page.evaluate(() => ({
        h1Count: document.querySelectorAll('h1').length,
        hasCanonical: !!document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
        hasSeoGuide: !!document.querySelector('.game-seo-anchor'),
        hasLogoPreload: !!document.querySelector('link[rel="preload"][href="/newlogo.webp"]'),
        hudCount: document.querySelectorAll('[data-hud-card]').length,
        flagImgCount: document.querySelectorAll('.flag-safe-zone img').length,
        physTitleCount: document.querySelectorAll('.phys-hud-title').length,
        svgCount: document.querySelectorAll('svg.rsm-svg').length,
      }));
      assert.equal(audit.h1Count, 1, `${routePath}: prerender must contain exactly one h1`);
      assert.equal(audit.hasCanonical, true, `${routePath}: prerender missing canonical link`);
      assert.equal(audit.hasSeoGuide, true, `${routePath}: prerender missing GameSeoSection`);
      assert.equal(audit.hasLogoPreload, false, `${routePath}: game/map route must not preload hidden navbar logo`);
      assert.equal(audit.hudCount, 0, `${routePath}: prerender baked a viewport-dependent HUDCard`);
      assert.equal(audit.flagImgCount, 0, `${routePath}: prerender baked a random flag image`);
      assert.equal(audit.physTitleCount, 0, `${routePath}: prerender baked a random physical feature`);
      assert.equal(audit.svgCount, 0, `${routePath}: prerender baked a wrong-viewport map SVG`);
    } finally {
      await staticContext.close();
    }
  }

  // Navbar pages must retain the logo preload in prerendered HTML.
  {
    const homeContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
    try {
      await interceptNetwork(homeContext);
      const page = await homeContext.newPage();
      await page.goto(`${origin}/en`, { waitUntil: 'load' });
      const hasLogoPreload = await page.evaluate(() => !!document.querySelector('link[rel="preload"][href="/newlogo.webp"]'));
      assert.equal(hasLogoPreload, true, '/en: navbar route should keep /newlogo.webp preload');
    } finally {
      await homeContext.close();
    }
  }

  // 2. Live reload on 1920x1080 against the 1280x720 prerendered snapshot must paint HUDCard once at its final spot,
  //    and avoid duplicate or unnecessary country JSON network fetches.
  for (const { path: routePath, kind } of hudRoutes) {
    const liveContext = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en' });
    const page = await liveContext.newPage();
    const pageErrors = [];
    const jsonPaths = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('request', (req) => {
      const p = new URL(req.url()).pathname;
      if (p.endsWith('.json')) jsonPaths.push(p);
    });
    try {
      await interceptNetwork(liveContext, true);
      await liveContext.addInitScript(() => {
        window.__hudPaintSamples = [];
        let last = '';
        function sample() {
          const card = document.querySelector('[data-hud-card]');
          if (card) {
            const rect = card.getBoundingClientRect();
            const entry = {
              top: Math.round(rect.top),
              height: Math.round(rect.height),
              flag: card.querySelector('img')?.getAttribute('src') || null,
              title: card.querySelector('.phys-hud-title')?.textContent?.trim() || null,
            };
            const serialized = JSON.stringify(entry);
            if (serialized !== last) {
              window.__hudPaintSamples.push(entry);
              last = serialized;
            }
          }
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      });
      await page.goto(`${origin}${routePath}`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-hud-card]').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(300);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const samples = await page.evaluate(() => window.__hudPaintSamples);
      assert(samples.length >= 1, `${routePath}: expected at least one HUDCard paint`);
      const first = samples[0];
      assert(
        samples.every((s) => Math.abs(s.top - first.top) <= 1 && Math.abs(s.height - first.height) <= 1),
        `${routePath}: HUDCard jumped during load: ${JSON.stringify(samples)}`
      );
      if (kind === 'flag') {
        assert(first.flag && samples.every((s) => s.flag === first.flag), `${routePath}: HUDCard flashed a different flag: ${JSON.stringify(samples)}`);
        assert.equal(jsonPaths.filter((p) => p === '/countries-full.json').length, 1, `${routePath}: countries-full.json fetched more than once`);
        assert.equal(jsonPaths.filter((p) => p === '/countries-110m.json').length, 1, `${routePath}: countries-110m.json fetched more than once`);
      } else {
        assert(first.title && samples.every((s) => s.title === first.title), `${routePath}: HUDCard flashed a different feature: ${JSON.stringify(samples)}`);
        assert.equal(jsonPaths.filter((p) => p === '/countries-full.json').length, 0, `${routePath}: physical-geo must not prefetch countries-full.json`);
        assert.equal(jsonPaths.filter((p) => p === '/countries-110m.json').length, 0, `${routePath}: physical-geo must not prefetch countries-110m.json`);
      }
      assert.deepEqual(pageErrors, [], `${routePath}: JavaScript errors during prerender reload`);
    } catch (error) {
      await saveFailureScreenshot(page, `game-prerender-${kind}.png`);
      throw new Error(`game-prerender/${kind}: ${error.message}`, { cause: error });
    } finally {
      await liveContext.close();
    }
  }

  // 3. Guess the Country must fetch each static JSON at most once (no no-store duplicates).
  {
    const guessContext = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en' });
    const page = await guessContext.newPage();
    const jsonPaths = [];
    page.on('request', (req) => {
      const p = new URL(req.url()).pathname;
      if (p.endsWith('.json')) jsonPaths.push(p);
    });
    try {
      await interceptNetwork(guessContext);
      await page.goto(`${origin}/en/game/guess-country`, { waitUntil: 'domcontentloaded' });
      await page.locator('svg.rsm-svg').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(300);
      assert.equal(jsonPaths.filter((p) => p === '/countries-full.json').length, 1, '/en/game/guess-country: countries-full.json fetched more than once');
      assert.equal(jsonPaths.filter((p) => p === '/countries-110m.json').length, 1, '/en/game/guess-country: countries-110m.json fetched more than once');
    } finally {
      await guessContext.close();
    }
  }

  // 4. Selector pages (/game/flags and /game/physical-geo) must keep the selector card continuously visible
  //    at full opacity across prerender -> React mount (no LoadingFallback flash or double fade/scale animation).
  for (const { path: routePath, selector } of [
    { path: '/en/game/flags', selector: '.region-selector-content' },
    { path: '/en/game/physical-geo', selector: '.phys-category-content' },
  ]) {
    const selContext = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en' });
    const page = await selContext.newPage();
    try {
      await interceptNetwork(selContext, true);
      await selContext.addInitScript((sel) => {
        window.__selectorFrames = [];
        function sample() {
          const el = document.querySelector(sel);
          const loader = !!document.querySelector('[data-app-loading="true"]');
          const style = el ? getComputedStyle(el) : null;
          window.__selectorFrames.push({
            present: !!el,
            loader,
            opacity: style ? parseFloat(style.opacity) : 0,
            transform: style ? style.transform : 'none',
          });
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }, selector);
      await page.goto(`${origin}${routePath}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelectorAll('a').length > 3, undefined, { timeout: 10000 });
      await page.waitForTimeout(500);
      const frames = await page.evaluate(() => window.__selectorFrames);
      const observedFrames = frames.filter((f) => f.present || f.loader);
      assert(observedFrames.length > 0, `${routePath}: no selector frames sampled`);
      const badFrames = observedFrames.filter((f) => !(f.present && !f.loader && f.opacity >= 0.99 && f.transform === 'none'));
      assert.equal(
        badFrames.length,
        0,
        `${routePath}: selector card disappeared or re-animated during mount (${badFrames.length}/${observedFrames.length} bad frames): ${JSON.stringify(badFrames.slice(0, 5))}`
      );
    } finally {
      await selContext.close();
    }
  }
  console.log('[game-prerender] PASS neutral SEO HTML, zero-jump HUD paint, selector continuity, scoped logo preload, and deduplicated JSON fetches');
}
