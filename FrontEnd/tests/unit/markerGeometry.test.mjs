import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature as topoFeature } from 'topojson-client';

import { FRAME, calculateMapDimensions } from '../../src/utils/mapConstants.ts';
import { SMALL_ISLAND_MARKERS } from '../../src/utils/markerPositions.ts';
import {
  ZOOM_CONFIG,
  getMarkerRadius,
  getMarkerScreenRadius,
  getMarkerStrokeWidth,
} from '../../src/utils/markerSizing.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const topoRaw = fs
  .readFileSync(path.join(rootDir, 'public/countries-110m.json'), 'utf8')
  .replace(/^\uFEFF/, '');
const topology = JSON.parse(topoRaw);
const countriesGeo = topoFeature(topology, topology.objects[Object.keys(topology.objects)[0]]);
const qatarFeature = countriesGeo.features.find(
  (f) => String(f.properties?.name || '').toLowerCase() === 'qatar'
);
assert(qatarFeature, 'Qatar polygon missing in countries-110m.json');

const LESSER_ANTILLES = [
  'Saint Lucia',
  'Grenada',
  'Saint Vincent and the Grenadines',
  'Antigua and Barbuda',
  'Dominica',
  'Saint Kitts and Nevis',
  'Barbados',
];

const VIEWPORTS = [
  { name: 'small-phone-portrait', width: 320, height: 568, caribZoom: 24, gulfZoom: 38 },
  { name: 'android-portrait', width: 360, height: 640, caribZoom: 20, gulfZoom: 34 },
  { name: 'iphone-portrait', width: 390, height: 844, caribZoom: 18, gulfZoom: 30 },
  { name: 'phone-landscape', width: 800, height: 360, caribZoom: 14, gulfZoom: 26 },
  { name: 'tablet-narrow-portrait', width: 768, height: 1024, caribZoom: 12, gulfZoom: 22 },
  { name: 'tablet-portrait-809x915', width: 809, height: 915, caribZoom: 11, gulfZoom: 20 },
  { name: 'ipad-air-portrait', width: 820, height: 1180, caribZoom: 11, gulfZoom: 20 },
  { name: 'ipad-pro-portrait', width: 834, height: 1194, caribZoom: 11, gulfZoom: 20 },
  { name: 'tablet-landscape', width: 1024, height: 768, caribZoom: 10, gulfZoom: 18 },
  { name: 'laptop-1280x800', width: 1280, height: 800, caribZoom: 10, gulfZoom: 16 },
  { name: 'laptop-1366x768', width: 1366, height: 768, caribZoom: 10, gulfZoom: 16 },
  { name: 'desktop-1440x900', width: 1440, height: 900, caribZoom: 9, gulfZoom: 15 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, caribZoom: 8, gulfZoom: 14 },
  { name: 'ultrawide-2560x1080', width: 2560, height: 1080, caribZoom: 8, gulfZoom: 14 },
];

/** Exact fractional overlap area of two equal circles of radius r separated by distance d. */
function equalCircleOverlapFraction(d, r) {
  if (r <= 0 || d >= 2 * r) return 0;
  if (d <= 0) return 1;
  const ratio = d / (2 * r);
  const intersection = 2 * r * r * Math.acos(ratio) - 0.5 * d * Math.sqrt(4 * r * r - d * d);
  return intersection / (Math.PI * r * r);
}

/** Standard ray-casting point-in-ring test in projected 2D SVG coordinates. */
function pointInRing(pt, ring) {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function getProjectedRings(feature, projection) {
  const geom = feature.geometry;
  const polygons = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const rings = [];
  for (const poly of polygons) {
    const outer = poly[0].map((coord) => projection(coord)).filter(Boolean);
    if (outer.length >= 3) rings.push(outer);
  }
  return rings;
}

function buildProjectionForViewport(width, height) {
  const dims = calculateMapDimensions(width, height);
  const isDesktop = dims.width >= 768;
  const innerW = dims.width - FRAME * 2;
  const innerH = dims.height - FRAME * 2;
  const fitScale = Math.max(1, Math.round(innerW * 0.32));
  const projection = geoNaturalEarth1()
    .scale(fitScale)
    .translate([innerW / 2, innerH / 2])
    .center([0, 15]);
  return { dims, isDesktop, innerW, innerH, fitScale, projection };
}

test('marker sizes scale cleanly: readable at zoom=1, substantial on large desktop, bounded at max zoom', () => {
  // Narrow phone (360x640)
  const phone = buildProjectionForViewport(360, 640);
  const phoneAt1 = getMarkerScreenRadius(1, phone.isDesktop, 1, phone.innerW) * 2;
  const phoneAt25 = getMarkerRadius(25, phone.isDesktop, 1, phone.innerW) * 25 * 2;
  assert(phoneAt1 >= 7 && phoneAt1 <= 10, `Phone zoom=1 diameter should be [7, 10]px, got ${phoneAt1.toFixed(1)}px`);
  assert(phoneAt25 >= 20 && phoneAt25 <= 28, `Phone high-zoom diameter should be [20, 28]px, got ${phoneAt25.toFixed(1)}px`);

  // Portrait tablet (809x915)
  const tablet = buildProjectionForViewport(809, 915);
  const tabletAt1 = getMarkerScreenRadius(1, tablet.isDesktop, 1, tablet.innerW) * 2;
  const tabletAt15 = getMarkerRadius(15, tablet.isDesktop, 1, tablet.innerW) * 15 * 2;
  assert(tabletAt1 >= 12 && tabletAt1 <= 16, `Tablet zoom=1 diameter should be [12, 16]px, got ${tabletAt1.toFixed(1)}px`);
  assert(tabletAt15 >= 25 && tabletAt15 <= 32, `Tablet high-zoom diameter should be [25, 32]px, got ${tabletAt15.toFixed(1)}px`);

  // Full HD desktop (1920x1080): circles must feel genuinely large when zoomed in (>= 40px)
  const desktop = buildProjectionForViewport(1920, 1080);
  const desktopAt1 = getMarkerScreenRadius(1, desktop.isDesktop, 1, desktop.innerW) * 2;
  const desktopAt16 = getMarkerRadius(16, desktop.isDesktop, 1, desktop.innerW) * 16 * 2;
  const desktopAtMax = getMarkerRadius(ZOOM_CONFIG.maxZoom, desktop.isDesktop, 1, desktop.innerW) * ZOOM_CONFIG.maxZoom * 2;
  assert(desktopAt1 >= 12 && desktopAt1 <= 16, `Desktop zoom=1 diameter should be [12, 16]px, got ${desktopAt1.toFixed(1)}px`);
  assert(desktopAt16 >= 40 && desktopAt16 <= 52, `Desktop high-zoom diameter should be [40, 52]px, got ${desktopAt16.toFixed(1)}px`);
  assert(desktopAtMax <= 52, `Desktop max-zoom diameter should stay capped <= 52px, got ${desktopAtMax.toFixed(1)}px`);

  // Stroke remains crisp in screen pixels even at max zoom
  for (const isDesktop of [false, true]) {
    const screenStroke = getMarkerStrokeWidth(ZOOM_CONFIG.maxZoom, isDesktop, 1) * ZOOM_CONFIG.maxZoom;
    assert(screenStroke >= 1 && screenStroke <= 2.5, `Screen stroke at maxZoom out of [1, 2.5]px: ${screenStroke.toFixed(2)}px`);
  }

  // Guess Country multiplier (0.85) stays readable
  const guessDesktopAt1 = getMarkerScreenRadius(1, desktop.isDesktop, 0.85, desktop.innerW) * 2;
  assert(guessDesktopAt1 >= 10, `GuessCountry desktop zoom=1 diameter too small: ${guessDesktopAt1.toFixed(1)}px`);
});

test('Lesser Antilles markers have <= 25% overlap at realistic zoom across all 14 viewports', () => {
  for (const vp of VIEWPORTS) {
    const { isDesktop, innerW, projection } = buildProjectionForViewport(vp.width, vp.height);
    const rSvg = getMarkerRadius(vp.caribZoom, isDesktop, 1, innerW);
    const strokeSvg = getMarkerStrokeWidth(vp.caribZoom, isDesktop, 1);
    const visualRadiusSvg = rSvg + strokeSvg / 2;
    const screenDiameter = rSvg * vp.caribZoom * 2;

    assert(
      screenDiameter >= 18 && screenDiameter <= 52,
      `${vp.name} (${vp.width}x${vp.height}) at zoom=${vp.caribZoom}: marker diameter ${screenDiameter.toFixed(1)}px out of [18, 52]px`
    );

    for (let i = 0; i < LESSER_ANTILLES.length; i++) {
      for (let j = i + 1; j < LESSER_ANTILLES.length; j++) {
        const a = LESSER_ANTILLES[i];
        const b = LESSER_ANTILLES[j];
        const pa = projection(SMALL_ISLAND_MARKERS[a]);
        const pb = projection(SMALL_ISLAND_MARKERS[b]);
        assert(pa && pb, `Failed to project ${a} or ${b}`);
        const dSvg = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
        const overlap = equalCircleOverlapFraction(dSvg, visualRadiusSvg);

        assert(
          overlap <= 0.25,
          `${vp.name} (${vp.width}x${vp.height}) zoom=${vp.caribZoom}: ${a} <-> ${b} overlap is ${(overlap * 100).toFixed(1)}% (> 25%)`
        );
      }
    }

    // At higher zoom within maxZoom, every Lesser Antilles pair must separate completely (0% overlap).
    const separateZoom = Math.min(ZOOM_CONFIG.maxZoom, vp.caribZoom * 1.6);
    const sepRadius = getMarkerRadius(separateZoom, isDesktop, 1, innerW) + getMarkerStrokeWidth(separateZoom, isDesktop, 1) / 2;
    for (let i = 0; i < LESSER_ANTILLES.length; i++) {
      for (let j = i + 1; j < LESSER_ANTILLES.length; j++) {
        const pa = projection(SMALL_ISLAND_MARKERS[LESSER_ANTILLES[i]]);
        const pb = projection(SMALL_ISLAND_MARKERS[LESSER_ANTILLES[j]]);
        const dSvg = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
        const overlap = equalCircleOverlapFraction(dSvg, sepRadius);
        assert.equal(
          overlap,
          0,
          `${vp.name} zoom=${separateZoom}: ${LESSER_ANTILLES[i]} <-> ${LESSER_ANTILLES[j]} still overlap (${(overlap * 100).toFixed(1)}%)`
        );
      }
    }
  }
});

test('Bahrain marker covers <= 25% of Qatar polygon area at realistic zoom across all 14 viewports', () => {
  for (const vp of VIEWPORTS) {
    const { isDesktop, innerW, projection } = buildProjectionForViewport(vp.width, vp.height);
    const pathGen = geoPath(projection);
    const [[x0, y0], [x1, y1]] = pathGen.bounds(qatarFeature);
    const rings = getProjectedRings(qatarFeature, projection);
    const bahrainPt = projection(SMALL_ISLAND_MARKERS.Bahrain);
    assert(bahrainPt && rings.length > 0, `Missing projection for Qatar/Bahrain at ${vp.name}`);

    const rSvg = getMarkerRadius(vp.gulfZoom, isDesktop, 1, innerW) + getMarkerStrokeWidth(vp.gulfZoom, isDesktop, 1) / 2;
    const screenDiameter = getMarkerRadius(vp.gulfZoom, isDesktop, 1, innerW) * vp.gulfZoom * 2;
    assert(
      screenDiameter >= 20 && screenDiameter <= 52,
      `${vp.name} gulf zoom=${vp.gulfZoom}: Bahrain diameter ${screenDiameter.toFixed(1)}px out of [20, 52]px`
    );

    const steps = 40;
    let totalInsideQatar = 0;
    let coveredByBahrain = 0;
    for (let gx = 0; gx < steps; gx++) {
      const px = x0 + ((gx + 0.5) / steps) * (x1 - x0);
      for (let gy = 0; gy < steps; gy++) {
        const py = y0 + ((gy + 0.5) / steps) * (y1 - y0);
        if (rings.some((ring) => pointInRing([px, py], ring))) {
          totalInsideQatar++;
          if (Math.hypot(px - bahrainPt[0], py - bahrainPt[1]) <= rSvg) {
            coveredByBahrain++;
          }
        }
      }
    }

    assert(totalInsideQatar > 100, `${vp.name}: Qatar polygon sampling too sparse (${totalInsideQatar})`);
    const coveredFraction = coveredByBahrain / totalInsideQatar;
    assert(
      coveredFraction <= 0.25,
      `${vp.name} (${vp.width}x${vp.height}) zoom=${vp.gulfZoom}: Bahrain covers ${(coveredFraction * 100).toFixed(1)}% of Qatar (> 25%)`
    );

    const qatarScreenW = (x1 - x0) * vp.gulfZoom;
    const qatarScreenH = (y1 - y0) * vp.gulfZoom;
    assert(
      qatarScreenW >= 18 && qatarScreenH >= 32,
      `${vp.name} zoom=${vp.gulfZoom}: Qatar screen box too small (${qatarScreenW.toFixed(1)}x${qatarScreenH.toFixed(1)}px)`
    );
  }
});

test('all 29 island/enclave markers globally separate cleanly (<= 25% overlap) across all 14 viewports', () => {
  const names = Object.keys(SMALL_ISLAND_MARKERS);
  for (const vp of VIEWPORTS) {
    const { isDesktop, innerW, projection } = buildProjectionForViewport(vp.width, vp.height);
    const zoom = vp.caribZoom;
    const visualRadiusSvg = getMarkerRadius(zoom, isDesktop, 1, innerW) + getMarkerStrokeWidth(zoom, isDesktop, 1) / 2;

    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const pa = projection(SMALL_ISLAND_MARKERS[names[i]]);
        const pb = projection(SMALL_ISLAND_MARKERS[names[j]]);
        if (!pa || !pb) continue;
        const dSvg = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
        const overlap = equalCircleOverlapFraction(dSvg, visualRadiusSvg);
        assert(
          overlap <= 0.25,
          `${vp.name} zoom=${zoom}: ${names[i]} <-> ${names[j]} overlap ${(overlap * 100).toFixed(1)}% (> 25%)`
        );
      }
    }
  }
});
