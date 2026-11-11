import { navigate } from '../../router/router';
import { EmojiArt, HubPage, TopicCard } from '../../ui/cards';

const bodyView = (view: string) => () => navigate(`/anatomy/body?view=${view}`);

export default function AnatomyHub() {
  return (
    <HubPage
      topic="anatomy"
      backTo="/"
      backLabel="Home"
      kicker="Human Anatomy"
      title="Explore the human body"
      text="Peel the body apart layer by layer, then watch the organs at work."
    >
      <h2 className="section-title">3D Anatomy Atlas</h2>
      <div className="card-grid">
        <TopicCard
          kicker="Real 3D models · 6 body systems"
          title="Anatomy Atlas"
          text="Skeleton, muscles, nerves, heart and vessels, and organs from the Z-Anatomy atlas. Tap any of 2,500 named parts to learn what it is."
          art={<EmojiArt emoji="🦴" />}
          cta="Explore"
          onClick={() => navigate('/anatomy/atlas')}
        />
      </div>

      <h2 className="section-title">Simple body explorer</h2>
      <div className="card-grid">
        <TopicCard
          compact
          kicker="Layers you can switch on and off"
          title="Whole Body"
          text="Skin, muscles, skeleton, organs, nerves and blood vessels. Tap an organ to learn about it."
          art={<EmojiArt emoji="🧍" />}
          onClick={bodyView('wholebody')}
        />
        <TopicCard
          compact
          kicker="Which organs work together?"
          title="Organ Systems"
          text="Light up one system at a time: circulatory, respiratory, digestive, nervous and more."
          art={<EmojiArt emoji="🫀" />}
          onClick={bodyView('systems')}
          delay={40}
        />
        <TopicCard
          compact
          kicker="Like an MRI scan"
          title="Cross-section"
          text="Slide a cutting plane through the body to see what is inside."
          art={<EmojiArt emoji="🔬" />}
          onClick={bodyView('crosssection')}
          delay={80}
        />
        <TopicCard
          compact
          kicker="From 1.7 m to 2 nm"
          title="Scale Zoom"
          text="Zoom from the whole body to an organ, a tissue, a cell and finally DNA."
          art={<EmojiArt emoji="🔍" />}
          onClick={bodyView('scalezoom')}
          delay={120}
        />
      </div>

      <h2 className="section-title">Physiology animations</h2>
      <div className="card-grid">
        <TopicCard compact kicker="Heart rate slider" title="Beating Heart" text="Four chambers beating in rhythm, with blood flow." art={<EmojiArt emoji="❤️" />} onClick={bodyView('heart')} />
        <TopicCard compact kicker="Breathing + gas exchange" title="Lungs" text="Lungs breathe in and out; zoom into an alveolus." art={<EmojiArt emoji="🫁" />} onClick={bodyView('lungs')} delay={40} />
        <TopicCard compact kicker="Lobes + a neuron" title="Brain" text="What each part of the brain does, and how a signal travels." art={<EmojiArt emoji="🧠" />} onClick={bodyView('brain')} delay={80} />
        <TopicCard compact kicker="Mouth to rectum" title="Digestion" text="Follow a bite of food through the digestive system." art={<EmojiArt emoji="🍽️" />} onClick={bodyView('digestion')} delay={120} />
      </div>
    </HubPage>
  );
}
