// In Cardboard and VR the page is hidden: an info sheet that opts in (BottomSheet `vr`)
// is shown as a floating card in the 3D view instead. One card at a time.
import { useSyncExternalStore } from 'react';

export interface VrCardContent {
  /** Changes when the content changes (the card is placed in front of you again). */
  key: string;
  title: string;
  subtitle?: string;
  text: string;
  close?: () => void;
}

let current: { owner: string; card: VrCardContent } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function showVrCard(owner: string, content: Omit<VrCardContent, 'key'>): void {
  const key = `${content.title}\n${content.subtitle ?? ''}\n${content.text}`;
  if (current?.owner === owner && current.card.key === key) {
    current.card.close = content.close;
    return;
  }
  current = { owner, card: { ...content, key } };
  emit();
}

export function hideVrCard(owner: string): void {
  if (current?.owner !== owner) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getCard = () => current?.card ?? null;

export function useVrCard(): VrCardContent | null {
  return useSyncExternalStore(subscribe, getCard, () => null);
}

/** At most `max` characters, ending at a sentence (or a word) where possible. */
export function shortText(text: string, max = 300): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  const word = cut.lastIndexOf(' ');
  return `${cut.slice(0, word > 0 ? word : max).replace(/[,;:]$/, '')}…`;
}
