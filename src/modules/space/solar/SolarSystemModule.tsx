import { useEffect, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import { SolarSystem } from './SolarSystem';
import { Stars } from './Stars';
import { CameraRig } from './CameraRig';
import { sim } from './simStore';
import { findBodyById, MAX_TRUE_DISTANCE, MAX_VISUAL_DISTANCE, type BodyData, type MoonData } from './solarSystemData';
import { ModuleShell } from '../../../ui/layout';
import { useRoute } from '../../../router/router';
import { HideInAr } from '../../../xr/ar/ArStage';
import { isPhoneCamera } from '../../../xr/viewModes';
import { OnlyIn3d, VrViewpoint } from '../../../xr/vr/VrViewpoint';
import type { ArOptions } from '../../../xr/ar/arTypes';
import type { XRViewerProps } from '../../../xr/XRViewer';
import { XRViewer } from '../../../xr/XRViewer';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button, IconButton, SegmentedControl, Slider, Toggle } from '../../../ui/controls';
import { IconHelp, IconPause, IconReset, IconSliders, IconTarget } from '../../../ui/icons';

type ScaleMode = 'visual' | 'true';

/** AR: a 1 m model floating over a table, or the Sun in the middle of the room with the planets around you. */
const SOLAR_AR: ArOptions = {
  frame: [-30, -1, -30, 30, 1, 30],
  sizes: [
    { id: 'table', label: 'Tabletop', scale: () => 0.5 / 30, rest: 'center', lift: 0.3, shadow: false, labelScale: 3 },
    { id: 'room', label: 'Walk inside', scale: () => 2.6 / 26, rest: 'center', lift: 1.2, shadow: false, labelScale: 1.5 },
  ],
};
/** AR Marker: floating over its card (sizes in card widths; names much bigger, the system is small). */
const SOLAR_CARD = {
  card: 'solar',
  sizes: [
    { id: 'card', label: 'On the card', scale: () => 1.3 / 60, rest: 'center', lift: 0.3, shadow: false, labelScale: 6 },
    { id: 'big', label: 'Big', scale: () => 2.6 / 60, rest: 'center', lift: 0.6, shadow: false, labelScale: 2.5 },
  ],
} as const satisfies XRViewerProps['marker'];
type Panel = 'none' | 'controls' | 'help';

const SPEED_PRESETS = [
  { value: '0', label: <IconPause size={18} />, reason: 'Pause' },
  { value: '1', label: '1×' },
  { value: '10', label: '10×' },
  { value: '100', label: '100×' },
];

// Friendly description of the current speed. At 1x, 1 Earth year = 60 s.
function speedDescription(speed: number): string {
  if (speed === 0) return 'Paused';
  const secondsPerYear = 60 / speed;
  if (secondsPerYear >= 1) {
    return `1 Earth year = ${secondsPerYear.toFixed(secondsPerYear >= 10 ? 0 : 1)} s`;
  }
  return `1 Earth year = ${(secondsPerYear * 1000).toFixed(0)} ms`;
}

function bodySubtitle(found: { data: BodyData | MoonData; isMoon: boolean; parent?: BodyData }): string {
  if (found.isMoon) return `Moon of ${found.parent?.name ?? 'a planet'}`;
  const body = found.data as BodyData;
  if (body.type === 'star') return 'Star · centre of the Solar System';
  const kind = body.type === 'dwarf' ? 'Dwarf planet' : 'Planet';
  const year =
    body.orbitalPeriodYears < 1
      ? `${(body.orbitalPeriodYears * 365.25).toFixed(0)}-day year`
      : `${body.orbitalPeriodYears.toFixed(1)}-year orbit`;
  return `${kind} · ${body.semiMajorAxisAU.toFixed(2)} AU from the Sun · ${year}`;
}

export default function SolarSystemModule() {
  const [chosenScale, setScaleMode] = useState<ScaleMode>('visual');
  // True scale does not fit in a room (or around you): AR, Magic Window and VR use the visual scale.
  const viewMode = useRoute().query.get('mode');
  const arMode = isPhoneCamera(viewMode);
  const scaleMode: ScaleMode = arMode ? 'visual' : chosenScale;
  const [timeSpeed, setTimeSpeed] = useState(1);
  const [showOrbits, setShowOrbits] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flyToken, setFlyToken] = useState(0);
  const [resetToken, setResetToken] = useState(0);
  const [panel, setPanel] = useState<Panel>('none');
  const [hasSelected, setHasSelected] = useState(false);

  // The scene reads the speed from the shared mutable store every frame.
  useEffect(() => {
    sim.timeSpeed = timeSpeed;
  }, [timeSpeed]);
  useEffect(
    () => () => {
      sim.timeSpeed = 1;
    },
    [],
  );

  const handleSelect = (id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
    setHasSelected(true);
    setPanel('none');
  };
  const resetView = () => {
    setSelectedId(null);
    setResetToken((n) => n + 1);
  };

  const selected = selectedId ? findBodyById(selectedId) : null;
  const showBar = !selected && panel === 'none';

  return (
    <ModuleShell
      title="Solar System"
      subtitle={scaleMode === 'true' ? 'True scale' : 'Visual scale'}
      backTo="/space"
      topic="space"
      actions={
        <IconButton label="How to explore" onClick={() => setPanel(panel === 'help' ? 'none' : 'help')}>
          <IconHelp />
        </IconButton>
      }
    >
      <XRViewer camera={{ position: [0, 25, 45], fov: 55, near: 0.01, far: 5000 }} onPointerMissed={() => setSelectedId(null)} ar={SOLAR_AR} marker={SOLAR_CARD}>
        <ambientLight intensity={0.18} />
        {/* In AR the room is the background, and the phone is the camera. */}
        <HideInAr>
          <Stars />
        </HideInAr>
        <SolarSystem
          scaleMode={scaleMode}
          showOrbits={showOrbits}
          showLabels={showLabels}
          selectedId={selectedId}
          onSelect={handleSelect}
        />
        <CameraRig selectedId={selectedId} scaleMode={scaleMode} flyToken={flyToken} resetToken={resetToken} />
        {/* Magic Window and VR: float above the planets, between Jupiter and Saturn, and look around. */}
        <VrViewpoint position={[0, 2.5, 15]} target={[0, 0, 0]} drag="look" unit={3} />
        <OnlyIn3d>
          <OrbitControls
            enablePan
            enableZoom
            enableRotate
            minDistance={0.5}
            maxDistance={scaleMode === 'true' ? MAX_TRUE_DISTANCE * 1.5 : MAX_VISUAL_DISTANCE * 3}
            makeDefault
            regress
          />
        </OnlyIn3d>
      </XRViewer>

      {!hasSelected && panel === 'none' && (
        <div className="hud-top">
          <div className="hint glass hint--temp">{arMode ? 'Tap a planet to read about it' : 'Tap a planet to fly to it'}</div>
        </div>
      )}

      {showBar && (
        <div className="hud-bottom">
          <div className="dock">
            <SegmentedControl
              label="Time speed"
              value={String(timeSpeed)}
              options={SPEED_PRESETS}
              onChange={(value) => setTimeSpeed(Number(value))}
            />
            <span className="dock__sep" />
            <IconButton label="Controls" onClick={() => setPanel('controls')}>
              <IconSliders />
            </IconButton>
            {/* In AR the phone is the camera: no camera buttons. */}
            {!arMode && (
              <IconButton label="Reset view" onClick={resetView}>
                <IconReset />
              </IconButton>
            )}
          </div>
        </div>
      )}

      {selected && (
        <BottomSheet
          key={selected.data.id}
          title={selected.data.name}
          subtitle={bodySubtitle(selected)}
          vr={selected.data.info}
          onClose={() => setSelectedId(null)}
          footer={
            arMode ? undefined : (
              <div className="btn-row">
                <Button variant="primary" icon={<IconTarget />} onClick={() => setFlyToken((n) => n + 1)}>
                  Fly here
                </Button>
                <Button icon={<IconReset />} onClick={resetView}>
                  Overview
                </Button>
              </div>
            )
          }
        >
          <p>{selected.data.info}</p>
          <div className="sheet__section">
            <div className="sheet__label">Key facts</div>
            <ul className="facts">
              {selected.data.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </div>
        </BottomSheet>
      )}

      {panel === 'controls' && !selected && (
        <BottomSheet title="Controls" onClose={() => setPanel('none')}>
          {!arMode && (
            <div className="sheet__section">
              <div className="sheet__label">Scale</div>
              <SegmentedControl
                label="Scale"
                value={scaleMode}
                options={[
                  { value: 'visual', label: 'Visual' },
                  { value: 'true', label: 'True scale' },
                ]}
                onChange={setScaleMode}
              />
              <p className="field__hint" style={{ marginTop: 6 }}>
                {scaleMode === 'visual'
                  ? 'Sizes and distances are squeezed so every planet is easy to see.'
                  : 'Real distances (1 AU = 8 units): see how empty space really is! The Sun is drawn smaller than real so it does not cover Mercury.'}
              </p>
            </div>
          )}
          <div className="sheet__section">
            <Slider
              label="Time speed"
              value={timeSpeed}
              min={0}
              max={100}
              step={0.5}
              onChange={setTimeSpeed}
              format={speedDescription}
              hint="Orbits use real periods and real elliptical shapes (Kepler's laws)."
            />
          </div>
          <div className="sheet__section">
            <Toggle label="Orbit lines" checked={showOrbits} onChange={setShowOrbits} />
            <Toggle label="Planet names" checked={showLabels} onChange={setShowLabels} />
          </div>
        </BottomSheet>
      )}

      {panel === 'help' && !selected && (
        <BottomSheet title="How to explore" onClose={() => setPanel('none')}>
          <ul className="facts">
            <li>Tap a planet, moon or the Sun to fly to it and read about it.</li>
            <li>Drag with one finger to turn. Pinch to zoom. Drag with two fingers to move.</li>
            <li>Tap empty space to let go of a planet.</li>
            <li>Use the speed buttons to fast-forward: at 1×, one Earth year takes one minute.</li>
            <li>Open Controls to switch between Visual and True scale.</li>
          </ul>
        </BottomSheet>
      )}
    </ModuleShell>
  );
}
