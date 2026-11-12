// Page building blocks: big image card, image tile, list row, topic hub page.
// Images are renders of our own 3D scenes (public/thumbs, made by scripts/render-thumbs.mjs).
import type { CSSProperties, ReactNode, SyntheticEvent } from 'react';
import { assetUrl } from '../three/assets';
import { goBack } from '../router/router';
import { Button } from './controls';
import { IconArrowRight, IconBack, IconChevronRight } from './icons';

interface CardProps {
  title: string;
  text: string;
  /** File in public/thumbs (e.g. "atlas.webp"). */
  image: string;
  onClick: () => void;
  /** Called when a finger touches the card: start loading the screen early. */
  onPrefetch?: () => void;
  /** Entrance delay (ms) for a gentle stagger. */
  delay?: number;
}

const showWhenLoaded = (e: SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.dataset.loaded = 'true';
};

function Thumb({ image }: { image: string }) {
  return <img src={assetUrl(`thumbs/${image}`)} alt="" decoding="async" draggable={false} onLoad={showWhenLoaded} />;
}

const stagger = (delay = 0): CSSProperties => ({ animationDelay: `${delay}ms` });

/** Large card: image on top, title and one line below. */
export function FeatureCard({ title, text, image, onClick, onPrefetch, delay }: CardProps) {
  return (
    <button type="button" className="feature" style={stagger(delay)} onClick={onClick} onPointerDown={onPrefetch}>
      <span className="feature__media">
        <Thumb image={image} />
      </span>
      <span className="feature__body">
        <span className="feature__text">
          <span className="feature__title">{title}</span>
          <span className="feature__desc">{text}</span>
        </span>
        <span className="feature__go" aria-hidden="true">
          <IconArrowRight size={18} />
        </span>
      </span>
    </button>
  );
}

/** Square image tile for 2-column grids. */
export function Tile({ title, text, image, onClick, onPrefetch, delay }: CardProps) {
  return (
    <button type="button" className="tile" style={stagger(delay)} onClick={onClick} onPointerDown={onPrefetch}>
      <span className="tile__media">
        <Thumb image={image} />
      </span>
      <span className="tile__text">
        <span className="tile__title">{title}</span>
        <span className="tile__desc">{text}</span>
      </span>
    </button>
  );
}

export interface ListRowProps {
  title: string;
  text?: string;
  image?: string;
  icon?: ReactNode;
  onClick: () => void;
  onPrefetch?: () => void;
}

/** Row in a grouped list. */
export function ListRow({ title, text, image, icon, onClick, onPrefetch }: ListRowProps) {
  return (
    <button type="button" className="list-row" onClick={onClick} onPointerDown={onPrefetch}>
      <span className="list-row__thumb">{image ? <Thumb image={image} /> : icon}</span>
      <span className="list-row__text">
        <span className="list-row__title">{title}</span>
        {text && <span className="list-row__desc">{text}</span>}
      </span>
      <IconChevronRight className="list-row__chev" size={20} />
    </button>
  );
}

export interface HubPageProps {
  topic: 'anatomy' | 'space';
  backTo: string;
  backLabel: string;
  title: string;
  text: string;
  children: ReactNode;
}

/** Scrollable landing page for a topic. */
export function HubPage({ topic, backTo, backLabel, title, text, children }: HubPageProps) {
  return (
    <div className={`screen topic-${topic}`}>
      <main className="page">
        <div className="page__inner">
          <Button className="page__back" variant="ghost" icon={<IconBack size={22} />} onClick={() => goBack(backTo)}>
            {backLabel}
          </Button>
          <h1 className="page-title">{title}</h1>
          <p className="page-lead">{text}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
