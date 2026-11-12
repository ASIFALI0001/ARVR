// The page side of AR "Place in Room": the start card (or the AR Quick Look link
// on iPhone), and in the session a top bar (exit, size, place again) and hints.
import { useEffect, useRef } from 'react';
import { Button, IconButton, SegmentedControl } from '../../ui/controls';
import { IconAR, IconClose, IconReset } from '../../ui/icons';
import type { ArController } from './useArController';

/** Quick Look links need an <img> as their first element (any image will do). */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function ArLayer({ ar }: { ar: ArController }) {
  if (!ar.active) return <ArStartCard ar={ar} />;
  return (
    <div className="ar-ui">
      <div className="ar-bar">
        <IconButton label="Exit AR" onClick={ar.exit}>
          <IconClose />
        </IconButton>
        {ar.sizes.length > 1 && (
          <div className="dock dock--small">
            <SegmentedControl label="Size" value={ar.size.id} options={ar.sizes.map((s) => ({ value: s.id, label: s.label }))} onChange={ar.setSize} />
          </div>
        )}
        <IconButton label="Place again" onClick={ar.replace} disabled={!ar.placed}>
          <IconReset />
        </IconButton>
      </div>
      <div className="ar-hint-row">
        {ar.placed ? (
          <div key="placed" className="hint glass hint--temp">
            Drag to move · pinch to resize · twist to turn
          </div>
        ) : (
          <div key={ar.surface ? 'tap' : 'find'} className="hint glass">
            {ar.surface ? 'Tap to place' : 'Move your phone slowly to find the floor or a table'}
          </div>
        )}
      </div>
    </div>
  );
}

function ArStartCard({ ar }: { ar: ArController }) {
  const quickLook = ar.kind === 'quicklook';
  const linkRef = useRef<HTMLAnchorElement>(null);
  // Open Apple's viewer as soon as the model is ready (the link stays for opening it again).
  useEffect(() => {
    if (ar.quickLookUrl) linkRef.current?.click();
  }, [ar.quickLookUrl]);

  if (!ar.kind) {
    return (
      <div className="ar-start">
        <div className="overlay__card ar-card">
          <h2>AR is not available here</h2>
          <p>This phone or browser cannot place 3D models in the room.</p>
          <Button variant="primary" size="lg" onClick={ar.exit}>
            Back to 3D
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="ar-start">
      <div className="overlay__card ar-card">
        <span className="ar-card__icon">
          <IconAR size={26} />
        </span>
        <h2>{quickLook ? 'See it in your room' : 'Place it in your room'}</h2>
        <p>
          {quickLook
            ? 'Opens Apple’s AR viewer. There the model stands still (no animation); pinch to resize it.'
            : 'Point the camera at the floor or a table and move the phone slowly. Works best in a bright room.'}
        </p>
        {ar.notice && <p className="ar-card__note">{ar.notice}</p>}
        {ar.error && (
          <p className="ar-card__error" role="alert">
            {ar.error}
          </p>
        )}
        {quickLook && ar.quickLookUrl ? (
          <a ref={linkRef} className="btn btn--primary btn--lg" rel="ar" href={ar.quickLookUrl} download="model.usdz">
            <img src={PIXEL} alt="" className="ar-card__pixel" />
            View in your room
          </a>
        ) : (
          <Button variant="primary" size="lg" onClick={ar.start} disabled={ar.busy || !ar.ready}>
            {ar.busy || !ar.ready ? (quickLook ? 'Preparing the model…' : 'Starting…') : quickLook ? 'View in your room' : 'Start AR'}
          </Button>
        )}
        <Button onClick={ar.exit}>Back to 3D</Button>
      </div>
    </div>
  );
}
