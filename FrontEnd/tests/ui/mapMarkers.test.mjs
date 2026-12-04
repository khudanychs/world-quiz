import assert from 'node:assert/strict';

const LESSER_ANTILLES = [
  'Saint Lucia',
  'Grenada',
  'Saint Vincent and the Grenadines',
  'Antigua and Barbuda',
  'Dominica',
  'Saint Kitts and Nevis',
  'Barbados',
];

export const MARKER_VIEWPORTS = [
  { name: 'phone-360x640', width: 360, height: 640, caribTargetZoom: 20, gulfTargetZoom: 34, minDiameter: 18, maxDiameter: 30 },
  { name: 'phone-390x844', width: 390, height: 844, caribTargetZoom: 18, gulfTargetZoom: 30, minDiameter: 18, maxDiameter: 30 },
  { name: 'tablet-portrait-768x1024', width: 768, height: 1024, caribTargetZoom: 12, gulfTargetZoom: 22, minDiameter: 22, maxDiameter: 36 },
  { name: 'tablet-portrait-809x915', width: 809, height: 915, caribTargetZoom: 11, gulfTargetZoom: 20, minDiameter: 22, maxDiameter: 36 },
  { name: 'tablet-portrait-820x1180', width: 820, height: 1180, caribTargetZoom: 11, gulfTargetZoom: 20, minDiameter: 22, maxDiameter: 36 },
  { name: 'tablet-landscape-1024x768', width: 1024, height: 768, caribTargetZoom: 10, gulfTargetZoom: 18, minDiameter: 26, maxDiameter: 44 },
  { name: 'laptop-1280x800', width: 1280, height: 800, caribTargetZoom: 10, gulfTargetZoom: 16, minDiameter: 32, maxDiameter: 52 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, caribTargetZoom: 9, gulfTargetZoom: 14, minDiameter: 34, maxDiameter: 54 },
];

/**
 * Zoom smoothly into a target element by dispatching wheel events centered on its
 * live screen coordinates, then wait for d3-zoom's end callback to update marker sizes.
 */
async function zoomIntoElement(page, selector, targetScale) {
  for (let step = 0; step < 30; step++) {
    const currentScale = await page.evaluate(() => {
      const transform = document.querySelector('g.rsm-zoomable-group')?.getAttribute('transform') || '';
      const match = transform.match(/scale\(([^)]+)\)/);
      return match ? parseFloat(match[1]) : 1;
    });
    if (currentScale >= targetScale) break;

    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const group = document.querySelector('g.rsm-zoomable-group');
      const rect = el.getBoundingClientRect();
      group.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -18,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        })
      );
    }, selector);
  }

  // Wait for d3-zoom's 150ms wheel-end timer to trigger onMoveEnd -> React marker radius update.
  await page.waitForTimeout(260);
}

/**
 * Browser-level hit-test and overlap verification in real Chromium DOM for the two tightest
 * map clusters (Lesser Antilles and Qatar/Bahrain) at a given viewport resolution.
 */
export async function checkMapMarkersClickability(harness, viewport) {
  const { browser, origin, interceptNetwork, saveFailureScreenshot } = harness;
  const label = `${viewport.name} (${viewport.width}x${viewport.height})`;
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    locale: 'en',
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    await interceptNetwork(context);

    // 1. Lesser Antilles cluster on Flag Match World
    await page.goto(`${origin}/en/game/flags/world`, { waitUntil: 'domcontentloaded' });
    await page.locator('circle[data-country="Saint Lucia"]').waitFor({ state: 'visible', timeout: 10000 });
    await zoomIntoElement(page, 'circle[data-country="Saint Lucia"]', viewport.caribTargetZoom);

    const antillesReport = await page.evaluate((names) => {
      const equalCircleOverlapFraction = (d, r) => {
        if (r <= 0 || d >= 2 * r) return 0;
        if (d <= 0) return 1;
        const ratio = d / (2 * r);
        const intersection = 2 * r * r * Math.acos(ratio) - 0.5 * d * Math.sqrt(4 * r * r - d * d);
        return intersection / (Math.PI * r * r);
      };

      const svgRect = document.querySelector('svg.rsm-svg').getBoundingClientRect();
      const markers = names.map((name) => {
        const el = document.querySelector(`circle[data-country="${name}"]`);
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return {
          name,
          cx,
          cy,
          diameter: (rect.width + rect.height) / 2,
          inSvg: cx >= svgRect.left && cx <= svgRect.right && cy >= svgRect.top && cy <= svgRect.bottom,
          hitCountry: hit?.getAttribute('data-country') || hit?.tagName || null,
        };
      });

      let maxOverlap = 0;
      let worstPair = '';
      for (let i = 0; i < markers.length; i++) {
        for (let j = i + 1; j < markers.length; j++) {
          const d = Math.hypot(markers[i].cx - markers[j].cx, markers[i].cy - markers[j].cy);
          const avgRadius = (markers[i].diameter + markers[j].diameter) / 4;
          const overlap = equalCircleOverlapFraction(d, avgRadius);
          if (overlap > maxOverlap) {
            maxOverlap = overlap;
            worstPair = `${markers[i].name} <-> ${markers[j].name}`;
          }
        }
      }

      return { markers, maxOverlap, worstPair };
    }, LESSER_ANTILLES);

    assert(
      antillesReport.maxOverlap <= 0.25,
      `${label}: Lesser Antilles overlap ${(antillesReport.maxOverlap * 100).toFixed(1)}% (> 25%) on ${antillesReport.worstPair}`
    );
    for (const marker of antillesReport.markers) {
      assert(
        marker.diameter >= viewport.minDiameter && marker.diameter <= viewport.maxDiameter,
        `${label}: ${marker.name} rendered diameter ${marker.diameter.toFixed(1)}px out of [${viewport.minDiameter}, ${viewport.maxDiameter}]px`
      );
      if (marker.inSvg) {
        assert.equal(
          marker.hitCountry,
          marker.name,
          `${label}: clicking center of ${marker.name} hit ${marker.hitCountry} instead`
        );
      }
    }

    // 2. Qatar & Bahrain cluster on fresh World load (so zoom centers cleanly on Persian Gulf)
    await page.goto(`${origin}/en/game/flags/world`, { waitUntil: 'domcontentloaded' });
    await page.locator('circle[data-country="Bahrain"]').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('path[data-country="Qatar"]').waitFor({ state: 'visible', timeout: 10000 });
    await zoomIntoElement(page, 'circle[data-country="Bahrain"]', viewport.gulfTargetZoom);

    const gulfReport = await page.evaluate(() => {
      const bahrain = document.querySelector('circle[data-country="Bahrain"]');
      const qatar = document.querySelector('path[data-country="Qatar"]');
      const bRect = bahrain.getBoundingClientRect();
      const qRect = qatar.getBoundingClientRect();

      const bCx = bRect.left + bRect.width / 2;
      const bCy = bRect.top + bRect.height / 2;
      const bahrainHit = document.elementFromPoint(bCx, bCy)?.getAttribute('data-country') || null;

      // Measure actual pixel-level coverage of Qatar's hit-testable polygon by Bahrain's circle.
      const steps = 20;
      let qatarTruePixels = 0;
      let qatarVisiblePixels = 0;
      let qatarCoveredByBahrain = 0;

      for (let gx = 0; gx < steps; gx++) {
        const px = qRect.left + ((gx + 0.5) / steps) * qRect.width;
        for (let gy = 0; gy < steps; gy++) {
          const py = qRect.top + ((gy + 0.5) / steps) * qRect.height;
          const liveHit = document.elementFromPoint(px, py)?.getAttribute('data-country') || null;
          if (liveHit === 'Qatar') {
            qatarTruePixels++;
            qatarVisiblePixels++;
          } else if (liveHit === 'Bahrain') {
            // Check whether Qatar actually lies underneath Bahrain at this pixel.
            const prevPE = bahrain.style.pointerEvents;
            bahrain.style.pointerEvents = 'none';
            const underHit = document.elementFromPoint(px, py)?.getAttribute('data-country') || null;
            bahrain.style.pointerEvents = prevPE;
            if (underHit === 'Qatar') {
              qatarTruePixels++;
              qatarCoveredByBahrain++;
            }
          }
        }
      }

      return {
        bahrainDiameter: (bRect.width + bRect.height) / 2,
        bahrainHit,
        qatarWidth: qRect.width,
        qatarHeight: qRect.height,
        qatarTruePixels,
        qatarVisiblePixels,
        qatarCoveredFraction: qatarTruePixels > 0 ? qatarCoveredByBahrain / qatarTruePixels : 1,
      };
    });

    assert(
      gulfReport.bahrainDiameter >= viewport.minDiameter && gulfReport.bahrainDiameter <= viewport.maxDiameter,
      `${label}: Bahrain diameter ${gulfReport.bahrainDiameter.toFixed(1)}px out of [${viewport.minDiameter}, ${viewport.maxDiameter}]px`
    );
    assert.equal(gulfReport.bahrainHit, 'Bahrain', `${label}: Bahrain center hit ${gulfReport.bahrainHit} instead of Bahrain`);
    assert(gulfReport.qatarVisiblePixels >= 20, `${label}: Qatar has too few clickable pixels (${gulfReport.qatarVisiblePixels})`);
    assert(
      gulfReport.qatarCoveredFraction <= 0.25,
      `${label}: Bahrain covers ${(gulfReport.qatarCoveredFraction * 100).toFixed(1)}% of Qatar (> 25%)`
    );

    assert.deepEqual(pageErrors, [], `${label}: JavaScript errors during marker clickability check`);
    console.log(
      `[map-markers] PASS ${label} (Antilles maxOverlap=${(antillesReport.maxOverlap * 100).toFixed(1)}%, Bahrain->Qatar cover=${(gulfReport.qatarCoveredFraction * 100).toFixed(1)}%)`
    );
  } catch (error) {
    await saveFailureScreenshot(page, `map-markers-${viewport.name}.png`);
    throw new Error(`map-markers/${label}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
