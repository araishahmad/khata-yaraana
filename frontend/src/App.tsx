import { Fragment, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, onUnauthorized, tokenStore } from './lib/api';
import { AppDataProvider, loadAll, useAppData, type LoadedData } from './lib/store';
import { RouteContext, href, takePendingRestore, useHashRoute, type Route } from './hooks/useHashRoute';
import { TabBar } from './components/TabBar';
import { useScrollReveal } from './lib/motion';
import { ToastProvider, useToast } from './components/Toast';
import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { GroupView } from './views/GroupView';
import { ProfileView } from './views/ProfileView';
import { JoinView } from './views/JoinView';
import { PaymentSetupView } from './views/PaymentSetupView';
import { PageHero } from './components/PageHero';
import { api } from './lib/api';
import type { InvitePreview } from './lib/types';
import { ConnectionErrorScreen, NotFoundView, PageBodySkeleton, SplashScreen } from './views/StatusScreens';

// Charts (Recharts) are the bulk of the bundle, so they live in their own chunk.
// It is fetched quietly once the user is signed in, so opening Analytics is instant.
const loadAnalytics = () => import('./views/AnalyticsView');
const AnalyticsView = lazy(() => loadAnalytics().then((m) => ({ default: m.AnalyticsView })));

function preloadWhenIdle(load: () => Promise<unknown>) {
  const run = () => void load().catch(() => {});
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}

type Navigate = (route: Route, options?: { replace?: boolean }) => void;

type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: LoadedData; key: number };

export default function App() {
  return (
    <ToastProvider>
      <SessionRoot />
    </ToastProvider>
  );
}

function SessionRoot() {
  useScrollReveal();
  const notify = useToast();
  const [route, navigate, visit] = useHashRoute();
  const [session, setSession] = useState<Session>(() => (tokenStore.get() ? { status: 'loading' } : { status: 'signedOut' }));
  const sessionCount = useRef(0);

  const signOut = useCallback(() => {
    tokenStore.clear();
    setSession({ status: 'signedOut' });
    navigate({ name: 'dashboard' }, { replace: true });
  }, [navigate]);

  const load = useCallback(async () => {
    setSession({ status: 'loading' });
    try {
      const data = await loadAll();
      setSession({ status: 'ready', data, key: ++sessionCount.current });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        tokenStore.clear();
        setSession({ status: 'signedOut' });
      } else {
        // Keep the token: the server may just be unreachable for a moment.
        setSession({ status: 'error', message: error instanceof Error ? error.message : 'Unknown error' });
      }
    }
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (tokenStore.get()) load();
  }, [load]);

  useEffect(() => {
    onUnauthorized(() => {
      tokenStore.clear();
      setSession({ status: 'signedOut' });
      notify('Your session has expired. Please sign in again.', 'info');
    });
    return () => onUnauthorized(null);
  }, [notify]);

  // Opened an invite link while signed out: show what you're joining on the sign-in screen.
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const inviteCode = route.name === 'join' ? route.code : null;
  const signedOut = session.status === 'signedOut';
  useEffect(() => {
    if (!signedOut || !inviteCode) {
      setInvite(null);
      return;
    }
    let cancelled = false;
    api
      .previewInvite(inviteCode)
      .then((preview) => !cancelled && setInvite(preview))
      .catch(() => !cancelled && setInvite(null));
    return () => {
      cancelled = true;
    };
  }, [signedOut, inviteCode]);

  const isReady = session.status === 'ready';
  useEffect(() => {
    if (isReady) preloadWhenIdle(loadAnalytics);
  }, [isReady]);

  // Switching between the sign-in screen and the app is a new page: start at the
  // top. (On small phones the sign-in button sits below the fold, so the scroll
  // position used to carry over and the dashboard opened half-way down.)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [session.status]);

  const authenticate = useCallback(async (token: string) => {
    tokenStore.set(token);
    try {
      const data = await loadAll();
      setSession({ status: 'ready', data, key: ++sessionCount.current });
    } catch (error) {
      tokenStore.clear();
      throw error;
    }
  }, []);

  switch (session.status) {
    case 'loading':
      return <SplashScreen />;
    case 'signedOut':
      return <AuthView onAuthenticated={authenticate} invite={invite} />;
    case 'error':
      return <ConnectionErrorScreen message={session.message} onRetry={load} onSignOut={signOut} />;
    case 'ready':
      return (
        <AppDataProvider key={session.key} initial={session.data} onLogout={signOut}>
          <Screen route={route} navigate={navigate} visit={visit} />
        </AppDataProvider>
      );
  }
}

function Screen({ route, navigate, visit }: { route: Route; navigate: Navigate; visit: number }) {
  // Everyone needs somewhere to be paid: until there is at least one account or wallet,
  // this step stands in for the whole app (new and existing accounts alike). The address
  // is left alone, so an invite link or a bookmarked group opens right after it.
  const needsPaymentDetails = useAppData().user.paymentMethods.length === 0;
  useLayoutEffect(() => {
    if (!needsPaymentDetails) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [needsPaymentDetails]);

  // Back/Forward: put the page back where it was, once it has rendered.
  useLayoutEffect(() => {
    const restore = takePendingRestore();
    if (restore !== null) window.scrollTo({ top: restore, behavior: 'instant' as ScrollBehavior });
  }, [visit]);

  if (needsPaymentDetails) return <PaymentSetupView />;

  return (
    <RouteContext.Provider value={route}>
      <SkipLink />
      <Page route={route} navigate={navigate} />
      <TabBar route={route} navigate={navigate} />
    </RouteContext.Provider>
  );
}

/** Keyboard shortcut past the navigation, shown only when focused with Tab. */
function SkipLink() {
  return (
    <button
      type="button"
      onClick={() => document.getElementById('main-content')?.focus()}
      className="fixed left-3 top-3 z-[80] -translate-y-24 rounded-lg bg-paper px-4 py-2.5 text-sm font-semibold text-forest shadow-lift transition-transform focus:translate-y-[env(safe-area-inset-top)] focus-visible:outline-2 focus-visible:outline-brass"
    >
      Skip to content
    </button>
  );
}

function Page({ route, navigate }: { route: Route; navigate: Navigate }) {
  const { groups } = useAppData();
  const group = 'groupId' in route && route.groupId ? groups.find((g) => g.id === route.groupId) : undefined;
  const missingGroup = 'groupId' in route && route.groupId !== undefined && !group;

  useEffect(() => {
    const page =
      missingGroup
        ? 'Not found'
        : route.name === 'group'
          ? group?.name
          : route.name === 'analytics'
            ? group
              ? `${group.name} analytics`
              : 'Analytics'
            : route.name === 'join'
              ? 'Join group'
              : route.name === 'profile'
              ? 'Profile'
              : null;
    document.title = page ? `${page} · KhataYaarana` : 'KhataYaarana';
  }, [route, group, missingGroup]);

  if (missingGroup) return <NotFoundView />;

  switch (route.name) {
    case 'group':
      return <GroupView key={group!.id} group={group!} onDeleted={() => navigate({ name: 'dashboard' }, { replace: true })} />;
    case 'analytics':
      return (
        // The header is outside the Suspense, so it never swaps or moves while the charts load.
        <Fragment key={group?.id ?? 'all'}>
          <PageHero
            eyebrow="Insights"
            breadcrumbs={
              group
                ? [
                    { label: 'Groups', href: href({ name: 'dashboard' }) },
                    { label: group.name, href: href({ name: 'group', groupId: group.id }) },
                    { label: 'Analytics' },
                  ]
                : undefined
            }
            title={group ? `${group.name} analytics` : 'Analytics'}
            subtitle={group ? `Where the money goes in ${group.name}.` : 'Spending patterns across all of your groups.'}
          />
          <Suspense fallback={<PageBodySkeleton />}>
            <AnalyticsView group={group} />
          </Suspense>
        </Fragment>
      );
    case 'join':
      return <JoinView key={route.code} code={route.code} navigate={navigate} />;
    case 'profile':
      return <ProfileView />;
    default:
      return <DashboardView navigate={navigate} />;
  }
}
