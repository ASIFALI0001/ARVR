import { lazy, Suspense, type ReactNode } from 'react';
import { useRoute } from './router/router';
import Home from './pages/Home';
import AnatomyHub from './modules/anatomy/AnatomyHub';
import SpaceHub from './modules/space/SpaceHub';
import { FullScreenLoader, ModuleErrorBoundary } from './ui/layout';
import { ToastHost } from './ui/toast';

// Each 3D module is its own chunk and is only downloaded when it is opened.
const SolarSystemModule = lazy(() => import('./modules/space/solar/SolarSystemModule'));
const DayNightSeasons = lazy(() => import('./modules/space/daynight/DayNightSeasons'));
const EclipsesMoonPhases = lazy(() => import('./modules/space/eclipses/EclipsesMoonPhases'));
const StarsBeyond = lazy(() => import('./modules/space/stars/StarsBeyond'));
const HumanBody = lazy(() => import('./modules/physiology/HumanBody'));
const AnatomyAtlas = lazy(() => import('./modules/anatomy/AnatomyAtlas'));

// Every screen has a URL: #/space/solar, #/anatomy/body?view=heart, …
const ROUTES: Record<string, () => ReactNode> = {
  '/': () => <Home />,
  '/anatomy': () => <AnatomyHub />,
  '/anatomy/atlas': () => <AnatomyAtlas />,
  '/anatomy/body': () => <HumanBody />,
  '/space': () => <SpaceHub />,
  '/space/solar': () => <SolarSystemModule />,
  '/space/daynight': () => <DayNightSeasons />,
  '/space/eclipses': () => <EclipsesMoonPhases />,
  '/space/stars': () => <StarsBeyond />,
};

export default function App() {
  const { path } = useRoute();
  const render = ROUTES[path] ?? ROUTES['/'];
  return (
    <>
      <ModuleErrorBoundary key={path}>
        <Suspense fallback={<FullScreenLoader label="Loading…" />}>{render()}</Suspense>
      </ModuleErrorBoundary>
      <ToastHost />
    </>
  );
}
