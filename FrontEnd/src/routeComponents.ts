import { createElement, lazy, type ComponentType, type FC } from 'react';
import { stripLocalePrefix } from './utils/localeRouting';

type RouteLoader = () => Promise<{ default: ComponentType }>;

interface RouteEntry {
  match: (plainPath: string) => boolean;
  preload: () => Promise<void>;
  Component: FC;
}

function createRouteEntry(match: (plainPath: string) => boolean, load: RouteLoader): RouteEntry {
  const LazyComponent = lazy(load);
  let resolved: ComponentType | null = null;
  return {
    match,
    async preload() {
      if (resolved) return;
      const mod = await load();
      resolved = mod.default;
    },
    Component: function RouteComponent() {
      return resolved ? createElement(resolved) : createElement(LazyComponent);
    },
  };
}

const routeEntries = {
  auth: createRouteEntry(
    (p) => p === '/auth' || p.startsWith('/auth/'),
    () => import('./components/Auth').then((m) => ({ default: m.Auth }))
  ),
  setNickname: createRouteEntry(
    (p) => p === '/set-nickname',
    () => import('./components/SetNickname').then((m) => ({ default: m.SetNickname }))
  ),
  settings: createRouteEntry(
    (p) => p === '/settings',
    () => import('./components/Settings').then((m) => ({ default: m.Settings }))
  ),
  worldMap: createRouteEntry(
    (p) => p === '/map' || p.startsWith('/map/'),
    () => import('./WorldMap')
  ),
  flagMatch: createRouteEntry(
    (p) => p === '/game/flags' || p.startsWith('/game/flags/'),
    () => import('./components/FlagMatchGame')
  ),
  cardMatch: createRouteEntry(
    (p) => p === '/game/shape-match',
    () => import('./components/CardMatchGame')
  ),
  physicalGeo: createRouteEntry(
    (p) => p === '/game/physical-geo' || p.startsWith('/game/physical-geo/'),
    () => import('./components/PhysicalGeoGame')
  ),
  guessCountry: createRouteEntry(
    (p) => p === '/game/guess-country',
    () => import('./components/GuessCountryGame')
  ),
  mainMenu: createRouteEntry(
    (p) => p === '/',
    () => import('./components/MainMenu')
  ),
  leaderboards: createRouteEntry(
    (p) => p === '/leaderboards',
    () => import('./pages/LeaderboardsPage')
  ),
  countryIndex: createRouteEntry(
    (p) => p === '/countries' || p.startsWith('/countries/'),
    () => import('./pages/CountryIndex')
  ),
  privacy: createRouteEntry(
    (p) => p === '/privacy',
    () => import('./pages/PrivacyPolicy')
  ),
  terms: createRouteEntry(
    (p) => p === '/terms',
    () => import('./pages/TermsConditions')
  ),
  notFound: createRouteEntry(
    () => false,
    () => import('./pages/NotFound')
  ),
};

const orderedEntries = Object.values(routeEntries);

/**
 * Resolves the active route's lazy chunk before createRoot().render() so React
 * replaces prerendered HTML directly with the live route instead of flashing
 * the Suspense LoadingFallback.
 */
export async function preloadInitialRoute(pathname: string): Promise<void> {
  const plainPath = stripLocalePrefix(pathname).replace(/\/+$/, '') || '/';
  const entry = orderedEntries.find((candidate) => candidate.match(plainPath));
  if (!entry) {
    return;
  }

  try {
    await entry.preload();
  } catch {
    // Let React.lazy handle retry/error boundary normally if preload fails.
  }
}

export const AuthRoute = routeEntries.auth.Component;
export const SetNicknameRoute = routeEntries.setNickname.Component;
export const SettingsRoute = routeEntries.settings.Component;
export const WorldMapRoute = routeEntries.worldMap.Component;
export const FlagMatchRoute = routeEntries.flagMatch.Component;
export const CardMatchRoute = routeEntries.cardMatch.Component;
export const PhysicalGeoRoute = routeEntries.physicalGeo.Component;
export const GuessCountryRoute = routeEntries.guessCountry.Component;
export const MainMenuRoute = routeEntries.mainMenu.Component;
export const LeaderboardsRoute = routeEntries.leaderboards.Component;
export const CountryIndexRoute = routeEntries.countryIndex.Component;
export const PrivacyPolicyRoute = routeEntries.privacy.Component;
export const TermsConditionsRoute = routeEntries.terms.Component;
export const NotFoundRoute = routeEntries.notFound.Component;
