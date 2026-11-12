import type { ReactNode } from 'react';
import { IconAR, IconCardboard, IconCube, IconMarker, IconPhoneMotion } from '../ui/icons';
import { useDeviceCapabilities } from './capabilities';
import { hasHeadsetVr, modeAvailability, VIEW_MODES, type ScreenModes, type ViewMode } from './viewModes';

const ICONS: Record<ViewMode, ReactNode> = {
  '3d': <IconCube />,
  magic: <IconPhoneMotion />,
  'ar-place': <IconAR />,
  'ar-marker': <IconMarker />,
  cardboard: <IconCardboard />,
};

export interface ViewModeListProps {
  /** Highlight this mode as the one in use. */
  current?: ViewMode;
  /** When given, available modes become tappable. */
  onPick?: (mode: ViewMode) => void;
  /** What the current screen supports (default: nothing beyond 3D). */
  screen?: ScreenModes;
}

/** The five ways to view a scene, with this phone's support for each. */
export function ViewModeList({ current, onPick, screen }: ViewModeListProps) {
  const caps = useDeviceCapabilities();
  const headset = hasHeadsetVr(caps);
  return (
    <div className="mode-list">
      {VIEW_MODES.map((mode) => {
        const availability = modeAvailability(mode.id, caps, screen);
        const isCurrent = mode.id === current;
        // On a VR headset, VR opens in the headset itself.
        const vrHeadset = mode.id === 'cardboard' && headset;
        const tag = isCurrent ? (
          <span className="tag tag--ok">In use</span>
        ) : availability.status === 'ok' ? (
          <span className="tag tag--ok">Works here</span>
        ) : availability.status === 'unsupported' ? (
          <span className="tag tag--warn">Not on this device</span>
        ) : (
          <span className="tag">{availability.reason}</span>
        );
        return (
          <button
            key={mode.id}
            type="button"
            className={['mode-item', isCurrent && 'is-current'].filter(Boolean).join(' ')}
            disabled={!onPick || !availability.available || isCurrent}
            onClick={() => onPick?.(mode.id)}
          >
            <span className="mode-item__icon">{ICONS[mode.id]}</span>
            <span>
              <span className="mode-item__name">
                {vrHeadset ? 'VR headset' : mode.name} {tag}
              </span>
              <span className="mode-item__desc">
                {vrHeadset ? 'Opens the scene in your headset. Point at a part and pull the trigger to select it.' : mode.description}
                {mode.id === 'ar-place' && caps.isIOS && availability.available && ' On iPhone it opens Apple’s AR viewer.'}
                {availability.status === 'unsupported' && ` ${availability.reason}`}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
