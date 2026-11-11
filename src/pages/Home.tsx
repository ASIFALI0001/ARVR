import { lazy, Suspense, useState } from 'react';
import { APP_SHORT_NAME, APP_TAGLINE } from '../config/app';
import { navigate } from '../router/router';
import { useDeviceCapabilities } from '../xr/capabilities';
import { ViewModeList } from '../xr/ViewModeList';
import { AnatomyArt, Logo, SpaceArt } from '../ui/art';
import { BottomSheet } from '../ui/BottomSheet';
import { TopicCard } from '../ui/cards';
import { Button } from '../ui/controls';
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
          <header className="hero">
            <div className="hero__brand">
              <Logo className="hero__logo" />
              <div>
                <div className="hero__name">{APP_SHORT_NAME}</div>
                <div className="hero__kicker">Anatomy &amp; Space · AR / VR</div>
              </div>
            </div>
            <h1>Learn by exploring in 3D, AR and VR</h1>
            <p>{APP_TAGLINE}</p>
          </header>

          <div className="card-grid">
            <TopicCard
              topic="anatomy"
              kicker="Biology"
              title="Human Anatomy"
              text="Bones, muscles and organs — plus a beating heart, breathing lungs and the brain."
              art={<AnatomyArt />}
              cta="Explore the body"
              onClick={() => navigate('/anatomy')}
            />
            <TopicCard
              topic="space"
              kicker="Space science"
              title="Solar System & Space"
              text="Planets and moons, day and night, eclipses, stars and black holes."
              art={<SpaceArt />}
              cta="Explore space"
              onClick={() => navigate('/space')}
              delay={80}
            />
          </div>

          <div className="page-actions">
            <Button icon={<IconEye />} onClick={() => setHowToOpen(true)}>
              How to view
            </Button>
          </div>

          {isDesktop && (
            <Suspense fallback={null}>
              <DesktopQR />
            </Suspense>
          )}

          <p className="footer-note">
            Planet textures: Solar System Scope (CC BY 4.0). 3D anatomy: Z-Anatomy (CC BY-SA 4.0).
          </p>
        </div>
      </main>

      {howToOpen && (
        <BottomSheet modal title="How to view" subtitle="Every 3D screen can be viewed in these ways" initialSnap="full" onClose={() => setHowToOpen(false)}>
          <ViewModeList />
        </BottomSheet>
      )}
    </div>
  );
}
