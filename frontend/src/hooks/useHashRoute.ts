import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type Route =
  | { name: 'dashboard' }
  | { name: 'group'; groupId: string }
  | { name: 'analytics'; groupId?: string }
  | { name: 'profile' }
  | { name: 'join'; code: string };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'groups' && parts[1]) {
    return parts[2] === 'analytics' ? { name: 'analytics', groupId: parts[1] } : { name: 'group', groupId: parts[1] };
  }
  if (parts[0] === 'analytics') return { name: 'analytics' };
  if (parts[0] === 'profile') return { name: 'profile' };
  if (parts[0] === 'join' && parts[1]) return { name: 'join', code: parts[1].toUpperCase().replace(/[^A-Z0-9]/g, '') };
  return { name: 'dashboard' };
}

export function href(route: Route): string {
  switch (route.name) {
    case 'group':
      return `#/groups/${encodeURIComponent(route.groupId)}`;
    case 'analytics':
      return route.groupId ? `#/groups/${encodeURIComponent(route.groupId)}/analytics` : '#/analytics';
    case 'profile':
      return '#/profile';
    case 'join':
      return `#/join/${encodeURIComponent(route.code)}`;
    default:
      return '#/';
  }
}

/** The app's top-level sections, used by the tab bar and the navbar links. */
export type Section = 'groups' | 'analytics' | 'profile';

export function sectionOf(route: Route): Section {
  if (route.name === 'profile') return 'profile';
  if (route.name === 'analytics' && !route.groupId) return 'analytics';
  return 'groups'; // a group and its analytics live under Groups
}

export const RouteContext = createContext<Route>({ name: 'dashboard' });
export const useCurrentRoute = () => useContext(RouteContext);

// --- Scroll memory -----------------------------------------------------------
// Each history entry gets a key; we remember the scroll position per key so the
// browser's Back/Forward return you to where you were. New pages start at the top.
const scrollPositions = new Map<string, number>();
let pendingRestore: number | null = null;

/** Scroll position about to be restored for the page being shown, if any. */
export const peekPendingRestore = () => pendingRestore;

export function takePendingRestore() {
  const value = pendingRestore;
  pendingRestore = null;
  return value;
}

function currentEntryKey(): string {
  const state = window.history.state as { khataKey?: string } | null;
  if (state?.khataKey) return state.khataKey;
  const key = Math.random().toString(36).slice(2, 10);
  window.history.replaceState({ ...(state ?? {}), khataKey: key }, '');
  return key;
}

const scrollTop = () => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

/** Minimal hash router: browser Back/Forward, refresh and deep links all work. */
export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  // Bumped on every navigation so the app can apply the scroll position after rendering.
  const [visit, setVisit] = useState(0);

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    let key = currentEntryKey();
    let timer = 0;
    const save = () => scrollPositions.set(key, window.scrollY);
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 120);
    };
    const onChange = () => {
      window.clearTimeout(timer);
      save(); // the page we're leaving (still on screen at this point)
      key = currentEntryKey();
      const saved = scrollPositions.get(key);
      if (saved !== undefined && saved > 0) {
        // Back/Forward to a page we've seen: restore after it renders.
        pendingRestore = saved;
      } else {
        pendingRestore = null;
        scrollTop();
      }
      setRoute(parseHash(window.location.hash));
      setVisit((v) => v + 1);
    };
    window.addEventListener('hashchange', onChange);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  const navigate = useCallback((next: Route, options: { replace?: boolean } = {}) => {
    const target = href(next);
    if (options.replace) {
      const key = Math.random().toString(36).slice(2, 10);
      window.history.replaceState({ khataKey: key }, '', target);
      pendingRestore = null;
      scrollTop();
      setRoute(parseHash(target));
      setVisit((v) => v + 1);
    } else {
      window.location.hash = target;
    }
  }, []);

  return [route, navigate, visit] as const;
}
