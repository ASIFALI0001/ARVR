import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { navigate, useRoute } from './router/router';
import Home from './pages/Home';
import AnatomyHub from './modules/anatomy/AnatomyHub';
import SpaceHub from './modules/space/SpaceHub';
import { FullScreenLoader, ModuleErrorBoundary } from './ui/layout';
import { ToastHost } from './ui/toast';
import { LEGACY_VIEWS, SCREENS } from './routes';

// Each 3D screen is its own chunk, downloaded when it is opened (or prefetched on touch).
const LAZY = Object.fromEntries(Object.entries(SCREENS).map(([path, load]) => [path, lazy(load)]));

// Every screen has a URL: #/space/solar, #/anatomy/atlas?sys=skeleton, …
const PAGES: Record<string, () => ReactNode> = {
  '/': () => <Home />,
  '/anatomy': () => <AnatomyHub />,
  '/space': () => <SpaceHub />,
};

function Legacy({ to }: { to: string }) {
  useEffect(() => navigate(to, { replace: true }), [to]);
  return null;
}

export default function App() {
  const { path, query } = useRoute();
  let screen: ReactNode;
  if (PAGES[path]) screen = PAGES[path]();
  else if (LAZY[path]) {
    const Screen = LAZY[path];
    screen = <Screen />;
  } else if (path === '/anatomy/body') {
    // Old Human Body Explorer links: the physiology views have their own screens now.
    screen = <Legacy to={LEGACY_VIEWS[query.get('view') ?? ''] ?? '/anatomy/atlas'} />;
  } else screen = PAGES['/']();

  return (
    <>
      <ModuleErrorBoundary key={path}>
        <Suspense fallback={<FullScreenLoader label="Loading…" />}>{screen}</Suspense>
      </ModuleErrorBoundary>
      <ToastHost />
    </>
  );
}
