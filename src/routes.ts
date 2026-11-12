// Lazy screen loaders. Each 3D screen is its own chunk; touching a card calls
// prefetch() so the chunk is usually ready by the time the finger lifts.
export const SCREENS = {
  '/anatomy/atlas': () => import('./modules/anatomy/AnatomyAtlas'),
  '/anatomy/heart': () => import('./modules/physiology/HeartModule'),
  '/anatomy/lungs': () => import('./modules/physiology/LungsModule'),
  '/anatomy/brain': () => import('./modules/physiology/BrainModule'),
  '/anatomy/digestion': () => import('./modules/physiology/DigestionModule'),
  '/space/solar': () => import('./modules/space/solar/SolarSystemModule'),
  '/space/daynight': () => import('./modules/space/daynight/DayNightSeasons'),
  '/space/eclipses': () => import('./modules/space/eclipses/EclipsesMoonPhases'),
  '/space/stars': () => import('./modules/space/stars/StarsBeyond'),
} as const;

export type ScreenPath = keyof typeof SCREENS;

/** Start downloading a screen's code (safe to call many times). */
export function prefetch(path: ScreenPath): void {
  void SCREENS[path]().catch(() => undefined);
}

/** Old Human Body Explorer links → the new screens. */
export const LEGACY_VIEWS: Record<string, string> = {
  heart: '/anatomy/heart',
  lungs: '/anatomy/lungs',
  brain: '/anatomy/brain',
  digestion: '/anatomy/digestion',
};
