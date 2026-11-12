// The app mark: a quiet monochrome sign (an orbit around a body), no gradients.
export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <circle cx="16" cy="16" r="5.5" fill="currentColor" />
      <ellipse cx="16" cy="16" rx="13" ry="5.2" stroke="currentColor" strokeWidth="1.6" opacity="0.55" transform="rotate(-28 16 16)" />
      <circle cx="26.2" cy="9.6" r="1.9" fill="currentColor" />
    </svg>
  );
}
