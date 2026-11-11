import { Text } from '@react-three/drei';
import type { ComponentProps, ReactNode } from 'react';
import { LABEL_FONT_URL } from './assets';

type TextProps = ComponentProps<typeof Text>;

// The bundled label font (Inter, Latin subset) lacks a few symbols. Swap them
// for close equivalents so troika never downloads a fallback font (offline!).
const REPLACEMENTS: Array<[RegExp, string]> = [
  [/→/g, '->'],
  [/←/g, '<-'],
  [/μ/g, 'µ'], // Greek mu → micro sign (in Latin-1)
  [/₂/g, '2'],
  [/₃/g, '3'],
  [/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''], // emoji
  [/\u{FE0F}/gu, ''], // emoji variation selector
];

function labelText(text: string): string {
  let out = text;
  for (const [pattern, replacement] of REPLACEMENTS) out = out.replace(pattern, replacement);
  return out;
}

function sanitize(children: ReactNode): ReactNode {
  if (typeof children === 'string') return labelText(children);
  if (Array.isArray(children)) return children.map((c) => (typeof c === 'string' ? labelText(c) : c));
  return children;
}

/** drei <Text> with our self-hosted font. Use this for every 3D label. */
export function Text3D({ children, font, ...props }: TextProps) {
  return (
    <Text font={font ?? LABEL_FONT_URL} {...props}>
      {sanitize(children)}
    </Text>
  );
}
