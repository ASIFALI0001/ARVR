import { navigate } from '../../router/router';
import { prefetch } from '../../routes';
import { FeatureCard, HubPage, Tile } from '../../ui/cards';

export default function AnatomyHub() {
  return (
    <HubPage topic="anatomy" backTo="/" backLabel="Home" title="Human Anatomy" text="A real 3D body, from bones to brain, and the organs at work.">
      <div className="feature-list">
        <FeatureCard
          title="Anatomy Atlas"
          text="Six body systems · 2,500 named parts"
          image="atlas.webp"
          onClick={() => navigate('/anatomy/atlas')}
          onPrefetch={() => prefetch('/anatomy/atlas')}
        />
      </div>

      <h2 className="section-title">How the body works</h2>
      <div className="tile-grid">
        <Tile title="Heart" text="Chambers, valves and blood flow" image="heart.webp" onClick={() => navigate('/anatomy/heart')} onPrefetch={() => prefetch('/anatomy/heart')} />
        <Tile title="Lungs" text="Breathing and gas exchange" image="lungs.webp" onClick={() => navigate('/anatomy/lungs')} onPrefetch={() => prefetch('/anatomy/lungs')} delay={40} />
        <Tile title="Brain" text="Lobes, deep parts, a neuron" image="brain.webp" onClick={() => navigate('/anatomy/brain')} onPrefetch={() => prefetch('/anatomy/brain')} delay={80} />
        <Tile title="Digestion" text="The journey of a meal" image="digestion.webp" onClick={() => navigate('/anatomy/digestion')} onPrefetch={() => prefetch('/anatomy/digestion')} delay={120} />
      </div>
    </HubPage>
  );
}
