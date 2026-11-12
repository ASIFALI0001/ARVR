// Shared frame for the physiology screens (heart, lungs, brain, digestion):
// loads the Z-Anatomy systems they need, shows loading / error states, and an
// info sheet for tapped parts.
import { useEffect, useRef, type ReactNode } from 'react';
import { navigate } from '../../router/router';
import { ModuleShell } from '../../ui/layout';
import { XRViewer } from '../../xr/XRViewer';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/controls';
import { IconPlay } from '../../ui/icons';
import { ANATOMY_BACKGROUND } from '../anatomy/sceneUtils';
import type { Rhythm } from './physio';
import type { ArOptions } from '../../xr/ar/arTypes';
import type { XRViewerProps } from '../../xr/XRViewer';

export interface PhysioShellProps {
  title: string;
  subtitle?: ReactNode;
  /** The 3D scene (rendered inside the viewer). */
  scene: ReactNode;
  /** Controls over the scene (hud-top / hud-bottom / sheets). */
  children?: ReactNode;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onPointerMissed?: () => void;
  clipping?: boolean;
  /** AR "Place in Room" sizes for what is shown. */
  ar?: ArOptions;
  /** The printed AR card for this screen. */
  marker?: XRViewerProps['marker'];
}

export function PhysioShell({ title, subtitle, scene, children, loading, failed, onRetry, onPointerMissed, clipping, ar, marker }: PhysioShellProps) {
  return (
    <ModuleShell title={title} subtitle={subtitle} backTo="/anatomy" topic="anatomy">
      <XRViewer
        camera={{ position: [0, 1.2, 1.4], fov: 36, near: 0.01, far: 30 }}
        gl={{ alpha: true, localClippingEnabled: clipping }}
        background={ANATOMY_BACKGROUND}
        onPointerMissed={onPointerMissed}
        ar={ar}
        marker={marker}
      >
        {scene}
      </XRViewer>
      {loading && !failed && (
        <div className="stage-loader" role="status">
          <div className="hint glass">
            <span className="spinner spinner--sm" />
            Loading the 3D model
          </div>
        </div>
      )}
      {failed ? (
        <div className="overlay" role="alert">
          <div className="overlay__card">
            <h2>Couldn&apos;t load the 3D model</h2>
            <p>Check the internet connection and try again. After the first visit it stays on this phone.</p>
            <Button variant="primary" size="lg" onClick={onRetry}>
              Try again
            </Button>
            <Button onClick={() => navigate('/anatomy', { direction: 'back' })}>Back</Button>
          </div>
        </div>
      ) : (
        children
      )}
    </ModuleShell>
  );
}

export interface PartInfo {
  title: string;
  subtitle?: string;
  text: string;
  facts?: string[];
  /** Another screen to open from the sheet. */
  link?: { label: string; to: string };
}

export function InfoSheet({ info, credit, onClose }: { info: PartInfo; credit: string; onClose: () => void }) {
  return (
    <BottomSheet
      key={info.title}
      title={info.title}
      subtitle={info.subtitle}
      vr={info.text}
      onClose={onClose}
      footer={
        info.link ? (
          <Button icon={<IconPlay />} onClick={() => navigate(info.link?.to ?? '/anatomy')}>
            {info.link.label}
          </Button>
        ) : undefined
      }
    >
      <p>{info.text}</p>
      {info.facts && info.facts.length > 0 && (
        <div className="sheet__section">
          <div className="sheet__label">Did you know?</div>
          <ul className="facts">
            {info.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="field__hint">{credit}</p>
    </BottomSheet>
  );
}

/** A scrolling trace of a rhythm's signal (ECG, breathing), drawn on a small canvas. */
export function LiveTrace({ rhythm, signal, width = 132, height = 40, color = '#f2f3f5' }: { rhythm: Rhythm; signal: (cycle: number) => number; width?: number; height?: number; color?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const samples = new Float32Array(width);
    let head = 0;
    let lastPhase = rhythm.phase;
    let id = 0;
    const draw = () => {
      // Two samples per pixel step of phase change keeps the speed independent of the rate.
      const steps = Math.min(width, Math.round((rhythm.phase - lastPhase) * 90));
      for (let i = 0; i < steps; i++) {
        const p = lastPhase + ((rhythm.phase - lastPhase) * (i + 1)) / steps;
        samples[head] = signal(p - Math.floor(p));
        head = (head + 1) % width;
      }
      if (steps > 0) lastPhase = rhythm.phase;
      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, 'rgba(242,243,245,0)');
      gradient.addColorStop(1, color);
      ctx.strokeStyle = gradient;
      ctx.beginPath();
      for (let x = 0; x < width; x++) {
        const v = samples[(head + x) % width];
        const y = height - 4 - v * (height - 8);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [rhythm, signal, width, height, color]);
  return <canvas ref={canvasRef} style={{ width, height }} aria-hidden="true" />;
}
