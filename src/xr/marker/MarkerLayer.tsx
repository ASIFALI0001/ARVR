// The page side of AR Marker: the start card (which printed card to use), and while the
// camera runs a slim bar (exit, size) and a hint until the card is found.
import { Button, IconButton, SegmentedControl } from '../../ui/controls';
import { IconClose } from '../../ui/icons';
import { cardImageUrl, MARKER_CARDS, PRINT_CARDS_URL } from './markers';
import type { MarkerController } from './useMarkerController';

export function MarkerLayer({ marker }: { marker: MarkerController }) {
  const card = marker.card ? MARKER_CARDS[marker.card] : null;
  if (!card) return null;

  if (!marker.active) {
    const starting = marker.status === 'starting';
    return (
      <div className="ar-start">
        <div className="overlay__card ar-card">
          <img className="marker-card__picture" src={cardImageUrl(card.id)} alt="" width={96} height={128} />
          <h2>Point at the {card.name}</h2>
          <p>Print the cards (or show one on another screen), lay it flat, and point the camera at it.</p>
          {marker.notice && <p className="ar-card__note">{marker.notice}</p>}
          {marker.error && (
            <p className="ar-card__error" role="alert">
              {marker.error}
            </p>
          )}
          <Button variant="primary" size="lg" onClick={marker.start} disabled={starting}>
            {starting ? 'Starting the camera…' : 'Start camera'}
          </Button>
          <a className="btn" href={PRINT_CARDS_URL} target="_blank" rel="noopener">
            Print the cards
          </a>
          <Button onClick={marker.exit}>Back to 3D</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="ar-ui">
      <div className="ar-bar">
        <IconButton label="Exit AR" onClick={marker.exit}>
          <IconClose />
        </IconButton>
        {marker.sizes.length > 1 && (
          <div className="dock dock--small">
            <SegmentedControl label="Size" value={marker.size.id} options={marker.sizes.map((s) => ({ value: s.id, label: s.label }))} onChange={marker.setSize} />
          </div>
        )}
        <span className="ar-bar__spacer" />
      </div>
      {!marker.tracked && (
        <div className="ar-hint-row">
          <div className="hint glass marker-hint">
            <img src={cardImageUrl(card.id)} alt="" width={27} height={36} />
            Point the camera at the {card.name}
          </div>
        </div>
      )}
    </div>
  );
}
