import { navigate } from '../../router/router';
import { prefetch } from '../../routes';
import { FeatureCard, HubPage, ListRow } from '../../ui/cards';

export default function SpaceHub() {
  return (
    <HubPage topic="space" backTo="/" backLabel="Home" title="Space" text="Fly between the planets, see why we have seasons and eclipses, and visit a black hole.">
      <div className="feature-list">
        <FeatureCard
          title="Solar System"
          text="Real orbits and textures · tap a planet to fly there"
          image="solar.webp"
          onClick={() => navigate('/space/solar')}
          onPrefetch={() => prefetch('/space/solar')}
        />
      </div>

      <h2 className="section-title">More to explore</h2>
      <div className="list">
        <ListRow title="Day, night & seasons" text="Tilt the Earth and orbit the Sun" image="daynight.webp" onClick={() => navigate('/space/daynight')} onPrefetch={() => prefetch('/space/daynight')} />
        <ListRow title="Eclipses & Moon phases" text="Every phase, every eclipse" image="eclipses.webp" onClick={() => navigate('/space/eclipses')} onPrefetch={() => prefetch('/space/eclipses')} />
        <ListRow title="Stars & beyond" text="Constellations, star life, black holes" image="stars.webp" onClick={() => navigate('/space/stars')} onPrefetch={() => prefetch('/space/stars')} />
      </div>
    </HubPage>
  );
}
