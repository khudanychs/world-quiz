import React, { useState, Suspense, useEffect, useRef, useMemo } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Navbar } from './components/Navbar';
import { useAuth } from './contexts/AuthContext';
import { AppInitializer } from './components/AppInitializer';
import {
  SUPPORTED_LOCALE_PREFIXES,
  stripLocalePrefix,
  getLanguageFromLocalePrefix,
  getBaseLanguage,
  buildLocalizedPath,
} from './utils/localeRouting';
import { fetchCountriesData, fetchCountriesTopology } from './utils/countriesData';
import { changeAppLanguage } from './i18n';
import { auth } from './firebase';
import {
  AuthRoute,
  SetNicknameRoute,
  SettingsRoute,
  WorldMapRoute,
  FlagMatchRoute,
  CardMatchRoute,
  PhysicalGeoRoute,
  GuessCountryRoute,
  MainMenuRoute,
  LeaderboardsRoute,
  CountryIndexRoute,
  NotFoundRoute,
  PrivacyPolicyRoute,
  TermsConditionsRoute,
} from './routeComponents';
import './App.css';
  
const LoadingFallback = () => {
  const { t } = useTranslation();
  return (
    <div style={{
      height: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0b1020',
      color: '#fff'
    }} data-app-loading="true">
      <div>{t('auth.appLoading')}</div>
    </div>
  );
};

/**
 * Route Protection Guards
 * 
 * - VerifiedOrGuestRoute: Blocks unverified email/password users
 * - GuestRoute: Only accessible to non-authenticated users
 * - ProtectedRoute: Requires authentication
 * 
 * All guards wait for `loading` to resolve before making routing decisions,
 * preventing flicker and incorrect redirects during auth initialization.
 */

function VerifiedOrGuestRoute({ children }: { children: React.ReactNode }) {
  const { user, logout, loading } = useAuth();
  const { t, i18n } = useTranslation();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  // Guest-first rendering keeps the home route responsive while auth resolves.
  if (loading) return <>{children}</>;
  
  const isEmailPasswordUser = user && user.email && !user.photoURL;
  if (user && !user.emailVerified && isEmailPasswordUser) {
    const handleCheckVerification = async () => {
      setChecking(true);
      setError('');
      try {
        if (auth.currentUser) {
          await auth.currentUser.reload();
          if (auth.currentUser.emailVerified) {
            window.location.reload();
            return;
          } else {
            setError(t('auth.verification.emailNotVerified'));
          }
        }
      } catch (e) {
        setError(t('auth.verification.checkFailed'));
      }
      setChecking(false);
    };
    
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', padding: '20px' }}>
        <div style={{ background: 'white', borderRadius: '16px', padding: '40px', maxWidth: '500px', textAlign: 'center' }}>
          <h2 style={{color: '#1a1a1a', marginBottom: '20px'}}>{t('auth.verification.title')}</h2>
          <p style={{color: '#666', fontSize: '16px', lineHeight: '1.6'}}>{t('auth.verification.instruction')}</p>
          {error && <p style={{color: '#e53e3e', fontSize: '14px', marginTop: '16px'}}>{error}</p>}
          <div style={{ display: 'flex', gap: '12px', marginTop: '24px', justifyContent: 'center' }}>
            <button onClick={handleCheckVerification} disabled={checking} style={{ padding: '12px 24px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white', borderRadius: '8px', cursor: 'pointer' }}>
              {checking ? t('auth.verification.checkingStatus') : t('auth.verification.verifyButton')}
            </button>
            <button onClick={async () => { await logout(); window.location.href = buildLocalizedPath('/', i18n.language); }} style={{ padding: '12px 24px', background: 'rgba(0, 0, 0, 0.1)', border: '1px solid #ddd', borderRadius: '8px', cursor: 'pointer' }}>
              {t('auth.verification.logoutGuest')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function GuestRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) return <LoadingFallback />;

  return !isAuthenticated ? <>{children}</> : <Navigate to='/' replace />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) return <LoadingFallback />;

  return isAuthenticated ? <>{children}</> : <Navigate to='/auth' replace />;
}

const appRoutes = [
  { path: 'auth', element: <GuestRoute><AuthRoute /></GuestRoute> },
  { path: 'set-nickname', element: <ProtectedRoute><SetNicknameRoute /></ProtectedRoute> },
  { path: '', element: <VerifiedOrGuestRoute><MainMenuRoute /></VerifiedOrGuestRoute> },
  { path: 'leaderboards', element: <VerifiedOrGuestRoute><LeaderboardsRoute /></VerifiedOrGuestRoute> },
  { path: 'countries/:countryCode?', element: <VerifiedOrGuestRoute><CountryIndexRoute /></VerifiedOrGuestRoute> },
  { path: 'map', element: <VerifiedOrGuestRoute><WorldMapRoute /></VerifiedOrGuestRoute> },
  { path: 'game/flags/:regionKey?', element: <VerifiedOrGuestRoute><FlagMatchRoute /></VerifiedOrGuestRoute> },
  { path: 'game/guess-country', element: <VerifiedOrGuestRoute><GuessCountryRoute /></VerifiedOrGuestRoute> },
  { path: 'game/physical-geo/:modeKey?', element: <VerifiedOrGuestRoute><PhysicalGeoRoute /></VerifiedOrGuestRoute> },
  { path: 'settings', element: <ProtectedRoute><SettingsRoute /></ProtectedRoute> },
  { path: 'terms', element: <TermsConditionsRoute /> },
  { path: 'game/shape-match', element: <VerifiedOrGuestRoute><CardMatchRoute /></VerifiedOrGuestRoute> },
  { path: 'privacy', element: <PrivacyPolicyRoute /> },
];

export default function App() {
  const { i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const isInitialMountRef = useRef(true);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const previousPlainPathRef = useRef<string>(stripLocalePrefix(location.pathname));

  useEffect(() => {
    isInitialMountRef.current = false;
  }, []);

  const prefixSegment = location.pathname.split('/').filter(Boolean)[0] || '';
  const lowerPrefixSegment = prefixSegment.toLowerCase();
  const languageFromPath = getLanguageFromLocalePrefix(prefixSegment);
  const plainPathname = stripLocalePrefix(location.pathname);
  const currentLanguage = getBaseLanguage(i18n.language);

  const { user } = useAuth();
  const isMapRoute = plainPathname.startsWith('/map');
  const isGameRoute = plainPathname.startsWith('/game');
  const isAuthRoute = ['/auth', '/set-nickname'].some(p => plainPathname.startsWith(p));
  const isPublicRoute = plainPathname === '/privacy' || plainPathname === '/terms';

  const shouldRedirect = useMemo(() => {
    if (lowerPrefixSegment === 'cz') {
      return {
        to: `${buildLocalizedPath(location.pathname, 'cs')}${location.search}${location.hash}`,
      };
    }

    if (!languageFromPath) {
      return { 
        to: `${buildLocalizedPath(location.pathname, currentLanguage)}${location.search}${location.hash}`
      };
    }

    // When navigating via browser Back/Forward (POP) after initial mount,
    // preserve the user's actively selected language rather than reverting
    // to the language recorded in previous history entries.
    if (!isInitialMountRef.current && navigationType === 'POP' && languageFromPath !== currentLanguage) {
      return {
        to: `${buildLocalizedPath(location.pathname, currentLanguage)}${location.search}${location.hash}`
      };
    }

    return null;
  }, [languageFromPath, location, currentLanguage, lowerPrefixSegment, navigationType]);

  useEffect(() => {
    if (shouldRedirect) {
      navigate(shouldRedirect.to, { replace: true });
    }
  }, [shouldRedirect, navigate]);

  useEffect(() => {
    if (!languageFromPath || shouldRedirect) {
      return;
    }

    // Synchronize app language from URL only when navigation is not a POP
    // (e.g. forward navigation to a specific localized path)
    if (navigationType !== 'POP' && currentLanguage !== languageFromPath) {
      void changeAppLanguage(languageFromPath);
    }
  }, [languageFromPath, currentLanguage, shouldRedirect, navigationType]);

  useEffect(() => {
    const previousPath = previousPlainPathRef.current;
    const currentPath = plainPathname;
    const isCountriesPath = (path: string) => path === '/countries' || path.startsWith('/countries/');
    const shouldKeepCountriesScroll = isCountriesPath(previousPath) && isCountriesPath(currentPath);

    if (!shouldKeepCountriesScroll) {
      contentRef.current?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
    previousPlainPathRef.current = currentPath;
  }, [plainPathname]);

  useEffect(() => {
    document.documentElement.lang = getBaseLanguage(i18n.language);
  }, [i18n.language]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.__WORLD_QUIZ_PRERENDER__) {
      return;
    }

    // Physical Geography uses GeoLand.json instead of countries-full/countries-110m;
    // skip warming unrelated country datasets when landing directly on it.
    const initialPath = stripLocalePrefix(window.location.pathname);
    if (initialPath.startsWith('/game/physical-geo')) {
      return;
    }

    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const shouldSkipPrefetch = connection?.saveData || connection?.effectiveType === '2g';
    if (shouldSkipPrefetch) {
      return;
    }

    let cancelled = false;
    const warmMapData = () => {
      if (cancelled) return;
      void fetchCountriesTopology().catch(() => {});
      void fetchCountriesData().catch(() => {});
    };

    const useIdleCallback = 'requestIdleCallback' in window;
    const idleId = useIdleCallback
      ? window.requestIdleCallback(warmMapData, { timeout: 1500 })
      : window.setTimeout(warmMapData, 1200);

    return () => {
      cancelled = true;
      if (useIdleCallback && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId as number);
      }
    };
  }, []);
  
  const isUnverified = user && !user.emailVerified && user.email && !user.photoURL;
  const hideNav = isMapRoute || isGameRoute || isAuthRoute || (isUnverified && !isPublicRoute);

  if (shouldRedirect) {
    return (
      <AppInitializer>
        <Navigate to={shouldRedirect.to} replace />
      </AppInitializer>
    );
  }
  
  return (
    <AppInitializer>
      {!hideNav && <Navbar />}
      <div
        ref={contentRef}
        className="container-fluid p-0"
        style={{
          marginTop: hideNav ? 0 : 64,
          height: hideNav ? '100dvh' : 'calc(100dvh - 64px)',
          width: '100%',
          // An opaque scroll surface lets desktop Chromium reuse rasterized content while scrolling.
          backgroundColor: '#0b1020',
          overflowX: 'hidden',
          overflowY: 'auto',
        }}
      >
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {appRoutes.map(({ path, element }) => (
              <React.Fragment key={path}>
                {SUPPORTED_LOCALE_PREFIXES.map((lang) => (
                  <Route key={`${lang}-${path}`} path={`/${lang}${path ? `/${path}` : ''}`} element={element} />
                ))}
              </React.Fragment>
            ))}
            {SUPPORTED_LOCALE_PREFIXES.map((lang) => (
              <Route key={`404-${lang}`} path={`/${lang}/*`} element={<NotFoundRoute />} />
            ))}
            <Route path='*' element={<NotFoundRoute />} />
          </Routes>
        </Suspense>
      </div>
    </AppInitializer>
  );
}
