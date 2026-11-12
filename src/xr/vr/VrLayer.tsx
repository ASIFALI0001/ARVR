// The page side of Magic Window and VR: the iPhone's motion question, the Cardboard and
// headset start cards, "Turn your phone sideways", and hints. In the Cardboard view the
// whole screen is one button: tap anywhere to leave VR.
import { useState, type ReactNode } from 'react';
import { Button } from '../../ui/controls';
import { IconCardboard, IconPhoneMotion, IconRotate } from '../../ui/icons';
import { getViewInsets } from '../../ui/viewInsets';
import type { VrController } from './useVrController';

export function VrLayer({ vr }: { vr: VrController }) {
  if (vr.kind === 'magic') {
    if (vr.needsMotion) {
      return (
        <StartCard vr={vr} icon={<IconPhoneMotion size={26} />} title="Look around by moving your phone" action="Allow motion" onAction={vr.allowMotion}>
          Your phone asks once if this page may use its motion sensor.
        </StartCard>
      );
    }
    return <MagicHint noSensor={vr.noSensor} />;
  }

  if (vr.kind === 'cardboard') {
    if (!vr.started) {
      return (
        <StartCard vr={vr} icon={<IconCardboard size={26} />} title="VR with a cardboard viewer" action={vr.busy ? 'Starting…' : 'Start VR'} onAction={vr.start}>
          Tap Start, turn your phone sideways and put it in the viewer. Look at a part for a moment to select it.
        </StartCard>
      );
    }
    if (!vr.landscape) {
      return (
        <div className="ar-start">
          <div className="overlay__card ar-card">
            <span className="ar-card__icon">
              <IconRotate size={26} />
            </span>
            <h2>Turn your phone sideways</h2>
            <p>Then put it in the viewer.</p>
            <Button onClick={vr.exit}>Back to 3D</Button>
          </div>
        </div>
      );
    }
    return (
      <>
        <span className="vr-divider" aria-hidden="true" />
        <button type="button" className="vr-tap" aria-label="Exit VR" onClick={vr.exit} />
        <div className="vr-ui">
          <div className="vr-exit-hint">
            <div className="hint glass hint--temp">Tap anywhere to exit VR</div>
          </div>
        </div>
      </>
    );
  }

  if (vr.kind === 'headset' && !vr.session) {
    return (
      <StartCard vr={vr} icon={<IconCardboard size={26} />} title="View it in VR" action={vr.busy || !vr.ready ? 'Starting…' : 'Enter VR'} onAction={vr.start}>
        Point with a controller (or your hand) and pull the trigger (or pinch) to select a part.
      </StartCard>
    );
  }
  return null;
}

/** Shown for a few seconds, just above whatever covers the bottom of the screen (dock, cards, a sheet). */
function MagicHint({ noSensor }: { noSensor: boolean }) {
  const [bottom] = useState(() => getViewInsets().bottom);
  return (
    <div className="vr-ui">
      <div className="vr-hint-row" style={{ bottom: Math.max(bottom, 80) + 12 }}>
        <div key={noSensor ? 'drag' : 'move'} className="hint glass hint--temp">
          {noSensor ? 'No motion sensor found: drag to look around' : 'Move your phone to look around · drag to turn'}
        </div>
      </div>
    </div>
  );
}

interface StartCardProps {
  vr: VrController;
  icon: ReactNode;
  title: string;
  action: string;
  onAction: () => void;
  children: ReactNode;
}

function StartCard({ vr, icon, title, action, onAction, children }: StartCardProps) {
  return (
    <div className="ar-start">
      <div className="overlay__card ar-card">
        <span className="ar-card__icon">{icon}</span>
        <h2>{title}</h2>
        <p>{children}</p>
        {vr.notice && <p className="ar-card__note">{vr.notice}</p>}
        {vr.error && (
          <p className="ar-card__error" role="alert">
            {vr.error}
          </p>
        )}
        <Button variant="primary" size="lg" onClick={onAction} disabled={vr.busy || !vr.ready}>
          {action}
        </Button>
        <Button onClick={vr.exit}>Back to 3D</Button>
      </div>
    </div>
  );
}
