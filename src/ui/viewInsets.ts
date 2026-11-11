// How much of the screen is covered by UI (top bar, bottom sheets). The 3D
// view uses this to keep the model centred in the part you can still see.
export interface ViewInsets {
  top: number;
  bottom: number;
  right: number;
}

const sources = new Map<string, Partial<ViewInsets>>();

export function setViewInset(source: string, inset: Partial<ViewInsets>): void {
  sources.set(source, inset);
}

export function clearViewInset(source: string): void {
  sources.delete(source);
}

/** Combined insets in CSS pixels (largest value per side). */
export function getViewInsets(): ViewInsets {
  const result: ViewInsets = { top: 0, bottom: 0, right: 0 };
  for (const inset of sources.values()) {
    result.top = Math.max(result.top, inset.top ?? 0);
    result.bottom = Math.max(result.bottom, inset.bottom ?? 0);
    result.right = Math.max(result.right, inset.right ?? 0);
  }
  return result;
}
