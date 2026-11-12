// A tiny hash router: every screen has a URL like `#/space/solar?mode=3d`,
// the phone's Back button works, and any demo step can be bookmarked.
// Moving between screens animates with the View Transitions API where the
// browser has it (Chrome, Safari 18+): forward slides in from the right,
// back from the left. Elsewhere the change is instant.
import { useMemo, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export interface RouteState {
  /** Normalised path, always starting with "/" (e.g. "/space/solar"). */
  path: string;
  /** Query string after the "?" inside the hash. */
  query: URLSearchParams;
}

type HistoryState = { idx?: number } | null;
type Direction = 'forward' | 'back' | 'none';

function readHash(): string {
  return window.location.hash || '#/';
}

function currentIdx(): number {
  return (window.history.state as HistoryState)?.idx ?? 0;
}

export function parseHash(hash: string): RouteState {
  const raw = hash.replace(/^#/, '') || '/';
  const [rawPath, rawQuery = ''] = raw.split('?');
  const path = '/' + rawPath.split('/').filter(Boolean).join('/');
  return { path, query: new URLSearchParams(rawQuery) };
}

// The hash React currently shows (it lags the URL for the length of a transition).
let committed = typeof window === 'undefined' ? '#/' : readHash();
let committedIdx = typeof window === 'undefined' ? 0 : currentIdx();
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

const getSnapshot = () => committed;

/** Show the screen for the current URL, animating when it is a different screen. */
function commit(direction: Direction): void {
  const next = readHash();
  if (next === committed) return;
  const apply = () => {
    committed = next;
    committedIdx = currentIdx();
    listeners.forEach((listener) => listener());
  };
  const otherScreen = parseHash(next).path !== parseHash(committed).path;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!otherScreen || direction === 'none' || reduceMotion || typeof document.startViewTransition !== 'function') {
    apply();
    return;
  }
  const root = document.documentElement;
  root.dataset.nav = direction;
  const transition = document.startViewTransition(() => flushSync(apply));
  transition.finished.finally(() => {
    if (root.dataset.nav === direction) delete root.dataset.nav;
  });
}

/** Current route; re-renders when the screen changes. */
export function useRoute(): RouteState {
  const hash = useSyncExternalStore(subscribe, getSnapshot, () => '#/');
  return useMemo(() => parseHash(hash), [hash]);
}

/** Build a hash link: href('/space/solar', { mode: '3d' }) → "#/space/solar?mode=3d". */
export function href(path: string, query?: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, value);
  }
  const qs = params.toString();
  return `#${path}${qs ? `?${qs}` : ''}`;
}

/** Go to a route. `replace` swaps the current history entry instead of adding one. */
export function navigate(to: string, opts: { replace?: boolean; direction?: Direction } = {}): void {
  const target = to.startsWith('#') ? to : `#${to}`;
  if (target === window.location.hash) return;
  const url = `${window.location.pathname}${window.location.search}${target}`;
  if (opts.replace) {
    window.history.replaceState({ idx: currentIdx() }, '', url);
  } else {
    window.history.pushState({ idx: currentIdx() + 1 }, '', url);
  }
  commit(opts.direction ?? (opts.replace ? 'none' : 'forward'));
}

/** True when the previous history entry belongs to this app (so `history.back()` stays inside it). */
export function canGoBack(): boolean {
  return currentIdx() > 0;
}

/** Change some query values of the current route (default: replace, no new history entry). */
export function setQuery(patch: Record<string, string | undefined>, opts: { replace?: boolean } = { replace: true }): void {
  const { path, query } = parseHash(readHash());
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) query.delete(key);
    else query.set(key, value);
  }
  navigate(href(path, Object.fromEntries(query)), opts);
}

/**
 * "Back" for the in-app back button: go back in history when we got here from
 * inside the app (keeps the phone Back button in sync), otherwise go to `fallback`.
 */
export function goBack(fallback: string): void {
  if (currentIdx() > 0) window.history.back();
  else navigate(fallback, { replace: true, direction: 'back' });
}

/** Call once at start-up: gives the first entry an index and listens for Back / Forward. */
export function initRouter(): void {
  if ((window.history.state as HistoryState)?.idx === undefined) {
    window.history.replaceState({ idx: 0 }, '', window.location.href);
  }
  committed = readHash();
  committedIdx = currentIdx();
  window.addEventListener('popstate', () => commit(currentIdx() < committedIdx ? 'back' : 'forward'));
  window.addEventListener('hashchange', () => commit('none')); // typed or pasted URLs
}
