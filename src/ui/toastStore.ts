// Toast message store: toast('Camera permission denied', { tone: 'warn' }).
export type ToastTone = 'info' | 'warn' | 'error';
export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function toast(message: string, opts: { tone?: ToastTone; durationMs?: number } = {}): void {
  const item: ToastItem = { id: nextId++, message, tone: opts.tone ?? 'info' };
  items = [...items.slice(-2), item];
  emit();
  window.setTimeout(() => {
    items = items.filter((t) => t.id !== item.id);
    emit();
  }, opts.durationMs ?? 3500);
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getToasts = (): ToastItem[] => items;
