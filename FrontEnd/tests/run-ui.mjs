import { createTestHarness, languages, widths } from './helpers/testHarness.mjs';
import { checkStaticPaint, checkRestoration } from './ui/auth.test.mjs';
import { checkLeaderboard, checkLeaderboardStaticSnapshot } from './ui/leaderboards.test.mjs';
import { checkFlagMatchSpam, checkFlagMatchHud } from './ui/flagMatch.test.mjs';
import { checkPhysicalGeoHud, checkPhysicalGeoLegend } from './ui/physicalGeo.test.mjs';
import { checkMapZoomControls } from './ui/mapZoom.test.mjs';
import { checkGamePrerenderNoFlash } from './ui/prerender.test.mjs';
import { MARKER_VIEWPORTS, checkMapMarkersClickability } from './ui/mapMarkers.test.mjs';

const suiteFilter = process.env.UI_TEST_SUITE
  ? new Set(process.env.UI_TEST_SUITE.split(',').map((s) => s.trim()))
  : null;
const shouldRun = (suite) => !suiteFilter || suiteFilter.has(suite);

const harness = await createTestHarness();

try {
  // Serialize the production app in memory exactly as the SEO prerenderer does.
  if (shouldRun('auth') || shouldRun('leaderboards') || shouldRun('prerender')) {
    await harness.buildPrerenderSnapshots([
      ...languages.flatMap((language) => [`/${language}`, `/${language}/leaderboards`]),
      '/en/game/flags',
      '/en/game/flags/world',
      '/en/game/physical-geo',
      '/en/game/physical-geo/mountains',
      '/en/map',
      '/en/game/guess-country',
    ]);
  }

  const cases = languages.flatMap((language) => widths.map((width) => ({ language, width })));
  if (shouldRun('auth')) {
    for (const { language, width } of cases) await checkStaticPaint(harness, language, width);
    console.log(`[auth-ui] PASS ${cases.length} prerender first paints with JavaScript disabled`);
  }

  if (shouldRun('leaderboards')) {
    for (const language of languages) await checkLeaderboardStaticSnapshot(harness, language);
  }

  const leaderboardWidths = [...new Set([Math.min(...widths), Math.max(...widths)])];
  const physicalGeoCases = [
    { width: 1280, height: 650, language: 'de' },
    { width: 1366, height: 768, language: 'de' },
    { width: 1920, height: 1080, language: 'en' },
    { width: 1920, height: 1080, language: 'cs' },
    { width: 1920, height: 1080, language: 'de' },
    { width: 2560, height: 1080, language: 'de' },
    { width: 192, height: 224, language: 'de' },
    { width: 320, height: 568, language: 'de' },
    { width: 390, height: 844, language: 'de' },
    { width: 640, height: 439, language: 'de' },
    { width: 640, height: 440, language: 'de' },
    { width: 800, height: 360, language: 'de' },
  ];

  const tasks = [
    ...(shouldRun('auth')
      ? cases.flatMap(({ language, width }) => [false, true].map((authenticated) => () => checkRestoration(harness, language, width, authenticated)))
      : []),
    ...(shouldRun('leaderboards')
      ? languages.flatMap((language) => leaderboardWidths.map((width) => () => checkLeaderboard(harness, language, width)))
      : []),
    ...(shouldRun('flagMatch')
      ? [...leaderboardWidths.map((width) => () => checkFlagMatchSpam(harness, width)), () => checkFlagMatchHud(harness)]
      : []),
    ...(shouldRun('prerender') ? [() => checkGamePrerenderNoFlash(harness)] : []),
    ...(shouldRun('mapZoom') ? [() => checkMapZoomControls(harness)] : []),
    ...(shouldRun('mapMarkers') ? MARKER_VIEWPORTS.map((viewport) => () => checkMapMarkersClickability(harness, viewport)) : []),
    ...(shouldRun('physicalGeo')
      ? [
          () => checkPhysicalGeoLegend(harness, 1440, 900, 'cs'),
          () => checkPhysicalGeoLegend(harness, 360, 740, 'de'),
          ...physicalGeoCases.map(({ width, height, language }) => () => checkPhysicalGeoHud(harness, width, height, language)),
        ]
      : []),
  ];

  let cursor = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (cursor < tasks.length) await tasks[cursor++]();
    })
  );

  console.log(
    `[ui] Passed all selected UI regression suites (${tasks.length} browser tasks${shouldRun('auth') ? `, ${cases.length} static auth paints` : ''}). All external traffic intercepted.`
  );
} catch (error) {
  console.error(`[ui] FAILED ${error.stack}\nScreenshots: ${harness.artifactDir}`);
  process.exitCode = 1;
} finally {
  await harness.close();
}
