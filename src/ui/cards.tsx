import type { CSSProperties, ReactNode } from 'react';
import type { Topic } from '../config/app';
import { goBack } from '../router/router';
import { Button } from './controls';
import { IconArrowRight, IconBack } from './icons';

export interface TopicCardProps {
  topic?: Topic;
  kicker: string;
  title: string;
  text: string;
  art?: ReactNode;
  cta?: string;
  onClick: () => void;
  /** Smaller card for module lists. */
  compact?: boolean;
  /** Stagger the entrance animation (ms). */
  delay?: number;
}

export function TopicCard({ topic, kicker, title, text, art, cta = 'Open', onClick, compact, delay = 0 }: TopicCardProps) {
  const style: CSSProperties = { animationDelay: `${delay}ms` };
  return (
    <button
      type="button"
      className={['topic-card', compact && 'module-card', topic && `topic-${topic}`].filter(Boolean).join(' ')}
      style={style}
      onClick={onClick}
    >
      {art && (
        <span className="topic-card__art" aria-hidden="true">
          {art}
        </span>
      )}
      <span className="topic-card__kicker">{kicker}</span>
      <span className="topic-card__title">{title}</span>
      <span className="topic-card__text">{text}</span>
      <span className="topic-card__cta">
        {cta} <IconArrowRight size={18} />
      </span>
    </button>
  );
}

export function EmojiArt({ emoji }: { emoji: string }) {
  return <span className="emoji-art">{emoji}</span>;
}

export interface HubPageProps {
  topic: Topic;
  backTo: string;
  backLabel: string;
  kicker: string;
  title: string;
  text: string;
  children: ReactNode;
}

/** Scrollable landing page for a topic (list of module cards). */
export function HubPage({ topic, backTo, backLabel, kicker, title, text, children }: HubPageProps) {
  return (
    <div className={`screen topic-${topic}`}>
      <main className="page">
        <div className="page__inner">
          <Button className="page__back" variant="ghost" icon={<IconBack />} onClick={() => goBack(backTo)}>
            {backLabel}
          </Button>
          <header className="hero">
            <p className="hero__kicker">{kicker}</p>
            <h1>{title}</h1>
            <p>{text}</p>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
