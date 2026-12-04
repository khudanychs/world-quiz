import assert from 'node:assert/strict';
import { existsSync, readdirSync, promises as fs } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(__dirname, '../..');
export const distDir = path.join(rootDir, 'dist');
export const artifactDir = process.env.UI_ARTIFACT_DIR || path.join(os.tmpdir(), `world-quiz-ui-${process.pid}`);
export const widths = (process.env.UI_TEST_WIDTHS || '320,390,1119,1120,1280,1440').split(',').map(Number);
export const languages = (process.env.UI_TEST_LANGUAGES || 'en,cs,de').split(',');

function resolveChromeExecutable() {
  if (process.env.PRERENDER_CHROME_PATH) {
    return process.env.PRERENDER_CHROME_PATH;
  }
  const systemCandidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const candidate of systemCandidates) {
    if (existsSync(candidate)) return candidate;
  }
  // Fall back to Playwright's cached Chromium binary if installed locally.
  const pwCacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (existsSync(pwCacheDir)) {
    const chromiumDirs = readdirSync(pwCacheDir)
      .filter((entry) => entry.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of chromiumDirs) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const candidate = path.join(pwCacheDir, dir, rel);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return '/usr/bin/google-chrome';
}

const executablePath = resolveChromeExecutable();

assert(widths.every((width) => Number.isInteger(width) && width >= 320), 'Invalid test viewport width');
assert(languages.every((language) => ['en', 'cs', 'de'].includes(language)), 'Invalid test language');

export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
};

export async function createTestHarness() {
  await fs.access(path.join(distDir, 'index.html')).catch(() => {
    throw new Error('Production build missing. Run pnpm --filter frontend build first.');
  });

  const translations = Object.fromEntries(
    await Promise.all(
      ['en', 'cs', 'de'].map(async (language) => [
        language,
        JSON.parse(await fs.readFile(path.join(rootDir, `src/locales/${language}/translation.json`), 'utf8')),
      ])
    )
  );

  const firebaseSource = await fs.readFile(path.join(rootDir, 'src/firebase.ts'), 'utf8');
  const apiKey = firebaseSource.match(/apiKey:\s*["']([^"']+)["']/)?.[1];
  assert(apiKey, 'Could not identify the public Firebase API key for the local persistence fixture');

  const rawMountains = JSON.parse(await fs.readFile(path.join(distDir, 'region_polys/Mountain ranges.json'), 'utf8'));
  const transantarcticGeom = rawMountains.objects.Mountainsrangesgeojson.geometries.find(
    (g) => g.properties && (g.properties.name_de === 'Transantarktisches Gebirge' || g.properties.NAME_EN === 'Transantarctic Mountains')
  );
  const alpsGeom = rawMountains.objects.Mountainsrangesgeojson.geometries.find(
    (g) => g.properties && g.properties.NAME_EN === 'Alps'
  );
  assert(transantarcticGeom && alpsGeom, 'Missing mountain geometries for local test fixture');

  const fixtureMountains = {
    ...rawMountains,
    objects: {
      Mountainsrangesgeojson: {
        type: 'GeometryCollection',
        geometries: [transantarcticGeom, alpsGeom],
      },
    },
  };
  const emptyElevationFixture = { type: 'FeatureCollection', features: [] };

  const fixtureUid = 'local-auth-ui-fixture';
  const fixtureName = 'VeryLongNicknameForLayoutTesting';
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'none' })}.${encode({
    sub: fixtureUid,
    user_id: fixtureUid,
    iat: now,
    auth_time: now,
    exp: now + 3600,
    firebase: { sign_in_provider: 'password' },
  })}.local-test-only`;

  const fixtureUser = {
    uid: fixtureUid,
    displayName: fixtureName,
    email: 'auth-ui@example.invalid',
    emailVerified: true,
    isAnonymous: false,
    providerData: [
      {
        providerId: 'password',
        uid: 'auth-ui@example.invalid',
        email: 'auth-ui@example.invalid',
        displayName: fixtureName,
        photoURL: null,
        phoneNumber: null,
      },
    ],
    stsTokenManager: {
      refreshToken: 'local-test-only',
      accessToken: token,
      expirationTime: Date.now() + 3600000,
    },
    createdAt: String(Date.now()),
    lastLoginAt: String(Date.now()),
    apiKey,
    appName: '[DEFAULT]',
  };

  const snapshots = new Map();
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/__auth-ui-seed') {
        response.setHeader('Content-Type', 'text/html');
        response.end('<!doctype html><title>Local auth fixture</title>');
        return;
      }
      if (snapshots.has(pathname)) {
        response.setHeader('Content-Type', 'text/html');
        response.end(snapshots.get(pathname));
        return;
      }
      let filePath = path.resolve(distDir, `.${pathname}`);
      if (!filePath.startsWith(`${distDir}${path.sep}`) && filePath !== distDir) {
        response.writeHead(400).end();
        return;
      }
      const stat = await fs.stat(filePath).catch(() => null);
      if (stat?.isDirectory()) filePath = path.join(filePath, 'index.html');
      if (!stat || !(await fs.stat(filePath).catch(() => null))) filePath = path.join(distDir, 'index.html');
      response.setHeader('Content-Type', mimeTypes[path.extname(filePath)] || 'application/octet-stream');
      response.end(await fs.readFile(filePath));
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  async function interceptNetwork(context, slow = false) {
    await context.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin) {
        if (slow && url.pathname.endsWith('.js')) await delay(200);
        await route.continue();
      } else if (url.hostname === 'identitytoolkit.googleapis.com' && url.pathname.endsWith('/accounts:lookup')) {
        if (slow) await delay(800);
        await route.fulfill({
          json: {
            users: [
              {
                localId: fixtureUid,
                displayName: fixtureName,
                email: fixtureUser.email,
                emailVerified: true,
                createdAt: fixtureUser.createdAt,
                lastLoginAt: fixtureUser.lastLoginAt,
                providerUserInfo: fixtureUser.providerData,
              },
            ],
          },
        });
      } else {
        await route.abort('blockedbyclient');
      }
    });
  }

  async function buildPrerenderSnapshots(routes) {
    const context = await browser.newContext();
    try {
      await interceptNetwork(context);
      await context.addInitScript(() => {
        window.__WORLD_QUIZ_PRERENDER__ = true;
      });
      const page = await context.newPage();
      for (const pathname of routes) {
        await page.goto(`${origin}${pathname}`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(
          () =>
            window.__WORLD_QUIZ_APP_MOUNTED__ &&
            [...document.querySelectorAll('[data-prerender-state]')].length > 0 &&
            [...document.querySelectorAll('[data-prerender-state]')].every(
              (node) => node.getAttribute('data-prerender-state') === 'ready'
            )
        );
        snapshots.set(pathname, await page.content());
      }
    } finally {
      await context.close();
    }
  }

  async function saveFailureScreenshot(page, filename) {
    if (!page) return;
    await fs.mkdir(artifactDir, { recursive: true });
    await page.screenshot({ path: path.join(artifactDir, filename) }).catch(() => {});
  }

  async function close() {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  return {
    rootDir,
    distDir,
    artifactDir,
    origin,
    browser,
    translations,
    apiKey,
    fixtureUser,
    fixtureMountains,
    emptyElevationFixture,
    interceptNetwork,
    buildPrerenderSnapshots,
    saveFailureScreenshot,
    close,
  };
}
