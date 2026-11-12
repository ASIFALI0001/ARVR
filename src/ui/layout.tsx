// Layout pieces: full-screen loader, top bar, module shell, error boundary.
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { clearViewInset, setViewInset } from './viewInsets';
import { ModuleContext, type ArLook } from './moduleContext';
import { goBack, navigate, setQuery, useRoute } from '../router/router';
import { useFullscreen } from '../hooks/useFullscreen';
import { useWakeLock } from '../hooks/useWakeLock';
import type { Topic } from '../config/app';
import { parseViewMode, VIEW_MODES } from '../xr/viewModes';
import { ViewModeList } from '../xr/ViewModeList';
import { BottomSheet } from './BottomSheet';
import { Button, IconButton } from './controls';
import { IconBack, IconEye, IconMaximize, IconMinimize, IconTarget } from './icons';

export function FullScreenLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loader" role="status">
      <div className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export interface TopBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Where the back arrow goes when there is no in-app history. */
  backTo: string;
  right?: ReactNode;
}

export function TopBar({ title, subtitle, backTo, right }: TopBarProps) {
  return (
    <header className="topbar">
      <IconButton label="Back" onClick={() => goBack(backTo)}>
        <IconBack />
      </IconButton>
      <div className="topbar__titles">
        <h1 className="topbar__title">{title}</h1>
        {subtitle && <p className="topbar__subtitle">{subtitle}</p>}
      </div>
      {right && <div className="topbar__right">{right}</div>}
    </header>
  );
}

export function FullscreenButton() {
  const { supported, active, toggle } = useFullscreen();
  if (!supported) return null;
  return (
    <IconButton label={active ? 'Exit full screen' : 'Full screen'} onClick={() => void toggle()}>
      {active ? <IconMinimize /> : <IconMaximize />}
    </IconButton>
  );
}

export interface ModuleShellProps {
  title: ReactNode;
  subtitle?: ReactNode;
  backTo: string;
  topic: Topic;
  /** Extra buttons in the top bar (left of the view-mode and full-screen buttons). */
  actions?: ReactNode;
  /** Show the view-mode picker (3D / Motion / AR / VR). */
  viewModes?: boolean;
  children: ReactNode;
}

/**
 * Frame for every 3D module: keeps the screen awake, and shows a top bar with
 * back, view-mode picker and full screen.
 */
export function ModuleShell({ title, subtitle, backTo, topic, actions, viewModes = true, children }: ModuleShellProps) {
  useWakeLock(true);
  const { query } = useRoute();
  const mode = parseViewMode(query.get('mode'));
  const modeInfo = VIEW_MODES.find((m) => m.id === mode) ?? VIEW_MODES[0];
  const [modesOpen, setModesOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [arSupported, setArSupported] = useState(false);
  const [markerSupported, setMarkerSupported] = useState(false);
  const [arLook, setArLook] = useState<ArLook>('none');
  const [recenter, setRecenterFn] = useState<(() => void) | null>(null);
  const setRecenter = useCallback((fn: (() => void) | null) => setRecenterFn(() => fn), []);
  const moduleContext = useMemo(() => ({ setArSupported, setMarkerSupported, setArLook, setRecenter }), [setRecenter]);

  // Report how much of the top is covered (top bar + floating top panels) so
  // the 3D view keeps the model in the free area. Re-measured after each render.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      let top = 0;
      let bottom = 0;
      // Hidden elements (display: none) have an empty box: skip them.
      root.querySelectorAll('.topbar__title, .topbar .btn, .hud-top > *').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width || rect.height) top = Math.max(top, rect.bottom);
      });
      root.querySelectorAll('.hud-bottom > *').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width || rect.height) bottom = Math.max(bottom, window.innerHeight - rect.top);
      });
      setViewInset('module-chrome', { top, bottom });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });
  useEffect(() => () => clearViewInset('module-chrome'), []);

  const classes = [
    'module',
    `topic-${topic}`,
    query.has('shot') && 'module--shot',
    arLook !== 'none' && arLook !== 'vr' && 'is-ar',
    arLook === 'overlay' && 'is-ar-overlay',
    arLook === 'marker' && 'is-marker',
    arLook === 'vr' && 'is-vr',
  ];
  return (
    <ModuleContext.Provider value={moduleContext}>
      <div ref={rootRef} className={classes.filter(Boolean).join(' ')}>
        <div className="module__stage">{children}</div>
        <TopBar
          title={title}
          subtitle={subtitle}
          backTo={backTo}
          right={
            <>
              {actions}
              {recenter && (
                <IconButton label="Recenter" onClick={recenter}>
                  <IconTarget />
                </IconButton>
              )}
              {viewModes && (
                <button
                  type="button"
                  className="btn mode-chip"
                  aria-label={`View mode: ${modeInfo.name}. Tap to change.`}
                  onClick={() => setModesOpen(true)}
                >
                  <IconEye size={20} />
                  {modeInfo.short}
                </button>
              )}
              <FullscreenButton />
            </>
          }
        />
        {modesOpen && (
          <BottomSheet modal title="How do you want to view this?" initialSnap="full" onClose={() => setModesOpen(false)}>
            <ViewModeList
              current={mode}
              screen={{ ar: arSupported, marker: markerSupported }}
              onPick={(next) => {
                setModesOpen(false);
                setQuery({ mode: next === '3d' ? undefined : next }, { replace: false });
              }}
            />
          </BottomSheet>
        )}
      </div>
    </ModuleContext.Provider>
  );
}

interface BoundaryState {
  error: Error | null;
}

/** Catches crashes inside a module and shows a friendly screen instead of a white page. */
export class ModuleErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Module crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="overlay" role="alert">
        <div className="overlay__card glass">
          <h2>Something went wrong</h2>
          <p>This screen hit a problem. Your phone is fine — let&apos;s go back and try again.</p>
          <Button variant="primary" size="lg" onClick={() => navigate('/', { replace: true })}>
            Back to Home
          </Button>
          <Button onClick={() => this.setState({ error: null })}>Try again</Button>
        </div>
      </div>
    );
  }
}
