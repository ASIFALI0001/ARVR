import { navigate } from '../../router/router';
import { EmojiArt, HubPage, TopicCard } from '../../ui/cards';

export default function SpaceHub() {
  return (
    <HubPage
      topic="space"
      backTo="/"
      backLabel="Home"
      kicker="Solar System & Space"
      title="Explore space"
      text="Fly between the planets, see why we have seasons and eclipses, and visit a black hole."
    >
      <div className="card-grid">
        <TopicCard
          compact
          kicker="8 planets, Pluto and major moons"
          title="Solar System"
          text="Real textures and real orbits. Tap a planet to fly to it and read about it."
          art={<EmojiArt emoji="🪐" />}
          onClick={() => navigate('/space/solar')}
        />
        <TopicCard
          compact
          kicker="Why does the Sun move?"
          title="Day, Night & Seasons"
          text="Tilt the Earth, move it around the Sun and watch day length change."
          art={<EmojiArt emoji="🌍" />}
          onClick={() => navigate('/space/daynight')}
          delay={40}
        />
        <TopicCard
          compact
          kicker="Shadows in space"
          title="Eclipses & Moon Phases"
          text="Move the Moon around the Earth and find every phase and eclipse."
          art={<EmojiArt emoji="🌘" />}
          onClick={() => navigate('/space/eclipses')}
          delay={80}
        />
        <TopicCard
          compact
          kicker="Constellations, star life, black holes"
          title="Stars & Beyond"
          text="Real constellations, the life of a star, and a black hole with a glowing disk."
          art={<EmojiArt emoji="✨" />}
          onClick={() => navigate('/space/stars')}
          delay={120}
        />
      </div>
    </HubPage>
  );
}
