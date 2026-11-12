import { lazy, Suspense, useState } from 'react';
import { APP_SHORT_NAME } from '../config/app';
import { navigate } from '../router/router';
import { prefetch } from '../routes';
import { useDeviceCapabilities } from '../xr/capabilities';
import { ViewModeList } from '../xr/ViewModeList';
import { Logo } from '../ui/art';
import { BottomSheet } from '../ui/BottomSheet';
import { FeatureCard, ListRow } from '../ui/cards';
import { IconEye } from '../ui/icons';

// The QR code library is only downloaded on desktop.
const DesktopQR = lazy(() => import('./DesktopQR'));

export default function Home() {
  const caps = useDeviceCapabilities();
  const [howToOpen, setHowToOpen] = useState(false);
  const isDesktop = !caps.isMobile && !caps.touch;

  return (
    <div className="screen">
      <main className="page">
        <div className="page__inner">
          <div className="wordmark">
            <Logo />
            {APP_SHORT_NAME}
          </div>
          <h1 className="page-title">Explore the body and the Solar System</h1>
          <p className="page-lead">Real 3D models you can turn, open up and place in your room.</p>

          <div className="feature-list feature-list--2">
            <FeatureCard
              title="Human Anatomy"
              text="Anatomy atlas, heart, lungs, brain, digestion"
              image="anatomy.webp"
              onClick={() => navigate('/anatomy')}
              onPrefetch={() => prefetch('/anatomy/atlas')}
            />
            <FeatureCard
              title="Space"
              text="Solar System, seasons, eclipses, stars"
              image="space.webp"
              onClick={() => navigate('/space')}
              onPrefetch={() => prefetch('/space/solar')}
              delay={60}
            />
          </div>

          <h2 className="section-title">Ways to view</h2>
          <div className="list">
            <ListRow title="3D, AR and VR" text="See what works on this phone" icon={<IconEye size={24} />} onClick={() => setHowToOpen(true)} />
          </div>

          {isDesktop && (
            <Suspense fallback={null}>
              <DesktopQR />
            </Suspense>
          )}

          <p className="footer-note">
            3D anatomy: Z-Anatomy (CC BY-SA 4.0). Heart, neuron and air-sac close-ups: jalmer, Versal and odesypt on Sketchfab (CC BY 4.0). Planet textures: Solar System Scope (CC BY 4.0).
          </p>
        </div>
      </main>

      {howToOpen && (
        <BottomSheet modal title="Ways to view" subtitle="Every 3D screen can be viewed like this" initialSnap="full" onClose={() => setHowToOpen(false)}>
          <ViewModeList />
        </BottomSheet>
      )}
    </div>
  );
}
