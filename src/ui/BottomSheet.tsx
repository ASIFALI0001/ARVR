// Thumb-friendly bottom sheet with three heights: peek (title only), half and
// full. Tap the header to toggle peek/half; drag it up or down to change size.
import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { IconClose } from './icons';
import { IconButton } from './controls';
import { clearViewInset, setViewInset } from './viewInsets';
import { hideVrCard, showVrCard } from '../xr/vr/vrCard';

export type SheetSnap = 'peek' | 'half' | 'full';
const ORDER: SheetSnap[] = ['peek', 'half', 'full'];
const DRAG_THRESHOLD = 40;

export interface BottomSheetProps {
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Shows a close (X) button; dragging down from "peek" also closes. */
  onClose?: () => void;
  /** Starting height. */
  initialSnap?: SheetSnap;
  /** Optional element at the right of the header (e.g. a play button). */
  headerAction?: ReactNode;
  /** Dim the screen behind the sheet; tapping the dimmed area closes it. */
  modal?: boolean;
  className?: string;
  label?: string;
  /** In Cardboard and VR, where the page is hidden, the sheet shows as a floating card with its title, subtitle and this text. */
  vr?: string;
}

/** Remount (change `key`) to reset the snap when the content changes. */
export function BottomSheet({ title, subtitle, children, footer, onClose, initialSnap = 'half', headerAction, modal, className, label, vr }: BottomSheetProps) {
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const [dragY, setDragY] = useState(0);
  const drag = useRef<{ y: number; id: number } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const insetId = useId();

  // The VR card (see `vr`); its Close button closes this sheet.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const vrTitle = typeof title === 'string' ? title : (label ?? '');
  const vrSubtitle = typeof subtitle === 'string' ? subtitle : undefined;
  const closable = onClose != null;
  useEffect(() => {
    if (vr == null) return;
    showVrCard(insetId, { title: vrTitle, subtitle: vrSubtitle, text: vr, close: closable ? () => onCloseRef.current?.() : undefined });
    return () => hideVrCard(insetId);
  }, [insetId, vr, vrTitle, vrSubtitle, closable]);

  // Tell the 3D view how much screen this sheet covers (bottom, or right side
  // when it is docked there in landscape) so the model stays in view.
  useLayoutEffect(() => {
    const el = sectionRef.current;
    if (!el || modal) return;
    const publish = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width && !rect.height) {
        clearViewInset(insetId); // hidden (display: none) covers nothing
        return;
      }
      const dockedRight = rect.left > window.innerWidth * 0.3;
      setViewInset(insetId, dockedRight ? { right: window.innerWidth - rect.left } : { bottom: window.innerHeight - rect.top });
    };
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(el);
    window.addEventListener('resize', publish);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', publish);
      clearViewInset(insetId);
    };
  }, [insetId, modal]);

  const step = (direction: -1 | 1) => {
    const index = ORDER.indexOf(snap) + direction;
    if (index < 0) {
      onClose?.();
      return;
    }
    setSnap(ORDER[Math.min(ORDER.length - 1, index)]);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    setDragY(Math.max(0, e.clientY - drag.current.y));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    const delta = e.clientY - drag.current.y;
    drag.current = null;
    setDragY(0);
    if (delta > DRAG_THRESHOLD) step(-1);
    else if (delta < -DRAG_THRESHOLD) step(1);
    else setSnap((s) => (s === 'peek' ? 'half' : 'peek')); // a tap
  };

  return (
    <>
    {modal && <div className="sheet-scrim" onClick={onClose} aria-hidden="true" />}
    <section
      ref={sectionRef}
      className={['sheet', modal && 'sheet--modal', dragY > 0 && 'is-dragging', className].filter(Boolean).join(' ')}
      data-snap={snap}
      aria-label={label ?? (typeof title === 'string' ? title : undefined)}
      style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
    >
      <div
        className="sheet__header"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setDragY(0);
        }}
      >
        <span className="sheet__handle" aria-hidden="true" />
        <div className="sheet__titles">
          <div className="sheet__title">{title}</div>
          {subtitle && <div className="sheet__subtitle">{subtitle}</div>}
        </div>
        {headerAction}
        {onClose && (
          <IconButton label="Close" className="btn--ghost" onClick={onClose}>
            <IconClose />
          </IconButton>
        )}
      </div>
      {children && <div className="sheet__body">{children}</div>}
      {footer && <div className="sheet__footer">{footer}</div>}
    </section>
    </>
  );
}
