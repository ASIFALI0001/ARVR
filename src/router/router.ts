// A tiny hash router: every screen has a URL like `#/space/solar?mode=3d`,
// the phone's Back button works, and any demo step can be bookmarked.
import { useMemo, useSyncExternalStore } from 'react';

export interface RouteState {
  /** Normalised path, always starting with "/" (e.g. "/space/solar"). */
  path: string;
  /** Query string after the "?" inside the hash. */
  query: URLSearchParams;
}

type HistoryState = { idx?: number } | null;

function readHash(): string {
  return window.location.hash || '#/';
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

export function parseHash(hash: string): RouteState {
  const raw = hash.replace(/^#/, '') || '/';
  const [rawPath, rawQuery = ''] = raw.split('?');
  const path = '/' + rawPath.split('/').filter(Boolean).join('/');
  return { path, query: new URLSearchParams(rawQuery) };
}

/** Current route; re-renders when the hash changes. */
export function useRoute(): RouteState {
  const hash = useSyncExternalStore(subscribe, readHash, () => '#/');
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

function currentIdx(): number {
  return (window.history.state as HistoryState)?.idx ?? 0;
}

/** Go to a route. `replace` swaps the current history entry instead of adding one. */
export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  const target = to.startsWith('#') ? to : `#${to}`;
  if (target === window.location.hash) return;
  const url = `${window.location.pathname}${window.location.search}${target}`;
  if (opts.replace) {
    window.history.replaceState({ idx: currentIdx() }, '', url);
  } else {
    window.history.pushState({ idx: currentIdx() + 1 }, '', url);
  }
  // pushState/replaceState don't fire hashchange, so tell subscribers ourselves.
  window.dispatchEvent(new HashChangeEvent('hashchange'));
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
  else navigate(fallback, { replace: true });
}

/** Call once at start-up so the first entry has an index. */
export function initRouter(): void {
  if ((window.history.state as HistoryState)?.idx === undefined) {
    window.history.replaceState({ idx: 0 }, '', window.location.href);
  }
}
