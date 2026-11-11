// Inline SVG artwork (no image downloads on the home screen).
import { useId } from 'react';

export function Logo({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2ee6c5" />
          <stop offset="1" stopColor="#9b8cff" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="#0b1226" stroke={`url(#${id})`} strokeWidth="2" />
      <ellipse cx="24" cy="24" rx="16" ry="7" fill="none" stroke={`url(#${id})`} strokeWidth="2.4" transform="rotate(-25 24 24)" />
      <circle cx="24" cy="24" r="6.5" fill={`url(#${id})`} />
      <circle cx="37.5" cy="17" r="2.6" fill="#ff7a9a" />
    </svg>
  );
}

export function AnatomyArt() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%">
      <defs>
        <radialGradient id={id} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffb3c4" />
          <stop offset="0.55" stopColor="#ff5d84" />
          <stop offset="1" stopColor="#a8173f" />
        </radialGradient>
      </defs>
      <circle cx="64" cy="58" r="48" fill="#2ee6c5" opacity="0.13" />
      <path d="M60 98C28 76 18 55 30 39c10-13 26-10 30 2 4-12 20-15 30-2 12 16 2 37-30 59z" fill={`url(#${id})`} />
      <polyline
        points="12,66 40,66 48,50 56,82 64,58 71,66 108,66"
        fill="none"
        stroke="#2ee6c5"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SpaceArt() {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" width="100%" height="100%">
      <defs>
        <radialGradient id={id} cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#ffe6b3" />
          <stop offset="0.5" stopColor="#f1a55a" />
          <stop offset="1" stopColor="#7d4126" />
        </radialGradient>
      </defs>
      <circle cx="62" cy="60" r="48" fill="#9b8cff" opacity="0.15" />
      <ellipse cx="60" cy="62" rx="50" ry="14" fill="none" stroke="#c9c1ff" strokeWidth="5" opacity="0.55" transform="rotate(-18 60 62)" />
      <circle cx="60" cy="60" r="26" fill={`url(#${id})`} />
      <path d="M12.5 77.5A50 14 -18 0 0 107.5 46.5" fill="none" stroke="#d9d3ff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="98" cy="22" r="3" fill="#fff" />
      <circle cx="20" cy="30" r="2" fill="#fff" opacity="0.8" />
      <circle cx="90" cy="100" r="2" fill="#fff" opacity="0.7" />
    </svg>
  );
}
