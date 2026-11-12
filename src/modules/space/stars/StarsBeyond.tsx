import { useEffect, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import ConstellationViewer from './ConstellationViewer';
import StarLifeCycle from './StarLifeCycle';
import BlackHole from './BlackHole';
import { CONSTELLATIONS } from './constellationData';
import { LIFE_STAGES } from './starLifeData';
import { setQuery, useRoute } from '../../../router/router';
import { ModuleShell } from '../../../ui/layout';
import { XRViewer } from '../../../xr/XRViewer';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button, Chip, SegmentedControl, Slider } from '../../../ui/controls';
import { IconPause, IconPlay } from '../../../ui/icons';
import { CameraPose } from '../../../three/CameraPose';
import { OnlyIn3d, VrViewpoint } from '../../../xr/vr/VrViewpoint';

type SubView = 'constellations' | 'lifecycle' | 'blackhole';

const SUB_VIEWS: { value: SubView; label: string }[] = [
  { value: 'constellations', label: 'Constellations' },
  { value: 'lifecycle', label: 'Star life' },
  { value: 'blackhole', label: 'Black hole' },
];

const CAMERA: Record<SubView, [number, number, number]> = {
  constellations: [0, 0, -0.1],
  lifecycle: [0, 4, 14],
  blackhole: [0, 4, 14],
};

function parseSubView(value: string | null): SubView {
  return value === 'lifecycle' || value === 'blackhole' ? value : 'constellations';
}

export default function StarsBeyond() {
  const { query } = useRoute();
  const subView = parseSubView(query.get('view'));
  const [selectedConstellation, setSelectedConstellation] = useState<string | null>(null);
  const [stageIndex, setStageIndex] = useState(2); // main sequence by default
  const [autoPlay, setAutoPlay] = useState(false);

  // Auto-play the life cycle: one stage every 3.5 s (cleared when paused or when leaving).
  useEffect(() => {
    if (!autoPlay || subView !== 'lifecycle') return;
    const id = window.setInterval(() => setStageIndex((i) => (i + 1) % LIFE_STAGES.length), 3500);
    return () => window.clearInterval(id);
  }, [autoPlay, subView]);

  const selected = CONSTELLATIONS.find((c) => c.id === selectedConstellation) ?? null;
  const stage = LIFE_STAGES[stageIndex];

  return (
    <ModuleShell title="Stars & Beyond" backTo="/space" topic="space">
      <XRViewer camera={{ position: CAMERA.constellations, fov: 70, near: 0.001, far: 5000 }} onPointerMissed={() => setSelectedConstellation(null)}>
        <CameraPose key={subView} position={CAMERA[subView]} />
        {subView === 'constellations' && (
          <>
            <ambientLight intensity={0.3} />
            <ConstellationViewer selectedId={selectedConstellation} onSelect={setSelectedConstellation} />
            {/* Look around from the centre of the sky sphere */}
            <VrViewpoint position={[0, 0, 0]} target={[0, 0, 1]} drag="look" />
            <OnlyIn3d>
              <OrbitControls enablePan={false} enableZoom={false} enableRotate minDistance={0.05} maxDistance={0.05} rotateSpeed={-0.3} target={[0, 0, 0]} makeDefault />
            </OnlyIn3d>
          </>
        )}
        {subView === 'lifecycle' && (
          <>
            <ambientLight intensity={0.2} />
            <StarLifeCycle stageIndex={stageIndex} />
            <VrViewpoint position={[0, 1.5, 12]} />
            <OnlyIn3d>
              <OrbitControls enablePan enableZoom enableRotate minDistance={3} maxDistance={40} target={[0, 0, 0]} makeDefault regress />
            </OnlyIn3d>
          </>
        )}
        {subView === 'blackhole' && (
          <>
            <ambientLight intensity={0.15} />
            <BlackHole />
            <VrViewpoint position={[0, 1.5, 12]} />
            <OnlyIn3d>
              <OrbitControls enablePan enableZoom enableRotate minDistance={4} maxDistance={50} target={[0, 0, 0]} makeDefault regress />
            </OnlyIn3d>
          </>
        )}
      </XRViewer>

      <div className="hud-top">
        <SegmentedControl label="Choose a view" scroll value={subView} options={SUB_VIEWS} onChange={(v) => setQuery({ view: v })} />
      </div>

      {subView === 'constellations' &&
        (selected ? (
          <BottomSheet key={selected.id} title={selected.name} subtitle={`Best seen: ${selected.bestSeen}`} vr={selected.description} onClose={() => setSelectedConstellation(null)}>
            <p>{selected.description}</p>
            <p className="field__hint" style={{ marginTop: 8 }}>
              {selected.hemisphere === 'north' ? 'Northern sky' : selected.hemisphere === 'south' ? 'Southern sky' : 'Near the celestial equator'}
            </p>
          </BottomSheet>
        ) : (
          <BottomSheet key="list" title="Constellations" subtitle="Drag to look around · tap a name" initialSnap="peek">
            <div className="chip-row">
              {CONSTELLATIONS.map((c) => (
                <Chip key={c.id} selected={false} onClick={() => setSelectedConstellation(c.id)}>
                  {c.name}
                </Chip>
              ))}
            </div>
          </BottomSheet>
        ))}

      {subView === 'lifecycle' && (
        <BottomSheet
          title={`${stageIndex + 1}. ${stage.name}`}
          subtitle={`How long: ${stage.durationLabel}`}
          headerAction={
            <Button variant={autoPlay ? 'primary' : 'default'} icon={autoPlay ? <IconPause size={18} /> : <IconPlay size={18} />} onClick={() => setAutoPlay(!autoPlay)}>
              {autoPlay ? 'Pause' : 'Play'}
            </Button>
          }
        >
          <Slider label="Stage" value={stageIndex} min={0} max={LIFE_STAGES.length - 1} onChange={setStageIndex} format={(v) => `${v + 1} of ${LIFE_STAGES.length}`} />
          <div className="btn-row" style={{ margin: '4px 0 10px' }}>
            <Button disabled={stageIndex === 0} onClick={() => setStageIndex(Math.max(0, stageIndex - 1))}>
              ← Previous
            </Button>
            <Button disabled={stageIndex === LIFE_STAGES.length - 1} onClick={() => setStageIndex(Math.min(LIFE_STAGES.length - 1, stageIndex + 1))}>
              Next →
            </Button>
          </div>
          <p>{stage.description}</p>
          <ul className="facts" style={{ marginTop: 8 }}>
            {stage.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <p className="field__hint" style={{ marginTop: 8 }}>
            Stages 1–6 are the life of a Sun-like star. Stages 7–8 show what happens to a much more massive star.
          </p>
        </BottomSheet>
      )}

      {subView === 'blackhole' && (
        <BottomSheet title="Black hole" subtitle="The strangest object in space" initialSnap="peek">
          <p>
            A black hole is a place where gravity is so strong that nothing — not even light — can escape once it gets too close. The edge is
            called the <b>event horizon</b>.
          </p>
          <p style={{ marginTop: 8 }}>
            The glowing ring around it is the <b>accretion disk</b>: gas, dust and shredded stars spiralling in at incredible speed. Friction
            heats it to millions of degrees, so it glows.
          </p>
          <ul className="facts" style={{ marginTop: 8 }}>
            <li>The hot inner disk is blue-white; the cooler outer disk is red-orange</li>
            <li>Real black holes were photographed in 2019 (M87*) and 2022 (Sgr A*, at our galaxy&apos;s centre)</li>
            <li>The thin bright ring around the event horizon is the photon ring</li>
          </ul>
        </BottomSheet>
      )}
    </ModuleShell>
  );
}
