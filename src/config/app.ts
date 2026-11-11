// App-wide names and colours. Change the name here and it changes everywhere.
export const APP_NAME = 'EduXR — Anatomy & Space';
export const APP_SHORT_NAME = 'EduXR';
export const APP_TAGLINE = 'Explore the human body and the Solar System in 3D, AR and VR — right on your phone.';

// Accent colours per topic (also defined as CSS variables in src/ui/tokens.css).
export const ACCENT = {
  anatomy: '#2ee6c5',
  space: '#9b8cff',
} as const;

export type Topic = keyof typeof ACCENT;
