// Lungs: the real Z-Anatomy lungs, airways and diaphragm breathing inside a
// glass rib cage. The lungs grow down and out as the diaphragm flattens, air
// streams in and out of the trachea, and a live curve shows the breath.
// "Air sacs" zooms into the alveoli, where oxygen and carbon dioxide swap places.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, Object3D, Vector3, type InstancedMesh } from 'three';
import { AirStream } from './airStream';
import { haptic, isTap } from '../../three/interaction';
import { IconButton, SegmentedControl } from '../../ui/controls';
import { IconLabel } from '../../ui/icons';
import { pieceAt, type SystemModel } from '../anatomy/atlasModel';
import { CameraRig, Label3D, StudioLights, XrayGhost } from '../anatomy/sceneKit';
import { frameBox, noRaycast, spreadLabels, type LabelSpec } from '../anatomy/sceneUtils';
import { InfoSheet, LiveTrace, PhysioShell, type PartInfo } from './common';
import { OrganLook, buildSubset, createSubsetRaycast, rules } from './organKit';
import { AlveoliScene } from './AlveoliScene';
import { GAS_COLORS } from './gasStream';
import { AR_CLOSE_UP, AR_ORGAN, CARD_BODY, CLOSE_UPS, CREDITS, Rhythm, breath, isShot, useCloseUp, usePhysioModels } from './physio';

const LEFT = 0;
const RIGHT = 1;
const AIRWAY = 2;
const DIAPHRAGM = 0;

const pickLungs = rules([
  [/lobe of left lung/, LEFT],
  [/lobe of right lung/, RIGHT],
  [/^Trachea$|bronch/i, AIRWAY],
]);
const pickDiaphragm = rules([[/^Diaphragm$/, DIAPHRAGM]]);
const pickRibCage = rules([[/rib \(|^Costal cartilage|^Sternum|^Manubrium|^Xiphoid|thoracic vertebra|^Clavicle/, 0]]);

const RATES = [
  { value: '12', label: 'Resting' },
  { value: '20', label: 'Walking' },
  { value: '32', label: 'Running' },
];

const INFO: Record<string, PartInfo> = {
  left: {
    title: 'Left lung',
    text: 'It has two lobes. It is a little smaller than the right lung, to make room for the heart.',
    facts: ['Each lung holds about 300 million tiny air sacs called alveoli.'],
  },
  right: {
    title: 'Right lung',
    text: 'It has three lobes. Air reaches every lobe through a tree of smaller and smaller tubes.',
    facts: ['Spread out flat, the inside surface of both lungs would cover about half a tennis court.'],
  },
  airway: {
    title: 'Trachea and bronchi',
    text: 'The windpipe carries air from the throat and splits into two bronchi, one for each lung, then into ever smaller branches.',
    facts: ['C-shaped rings of cartilage keep the trachea open.'],
  },
  diaphragm: {
    title: 'Diaphragm',
    text: 'A dome of muscle under the lungs. When it contracts it flattens and pulls down, so the lungs fill with air. When it relaxes, air flows out.',
    facts: ['Hiccups are sudden spasms of the diaphragm.'],
  },
};

type View = 'lungs' | 'alveoli';

/** In the air-sacs view the subtitle doubles as the key to the gas colours. */
const GAS_KEY = (
  <>
    <span className="key-dot" style={{ background: GAS_COLORS.oxygen }} />
    Oxygen in
    <span className="key-dot" style={{ background: GAS_COLORS.carbonDioxide, marginLeft: 12 }} />
    CO₂ out
  </>
);

export default function LungsModule() {
  const { models, failed, retry } = usePhysioModels(['organs', 'muscles', 'skeleton']);
  const [view, setView] = useState<View>('lungs');
  const [rate, setRate] = useState('12');
  const [labels, setLabels] = useState(() => !isShot());
  const [info, setInfo] = useState<PartInfo | null>(null);
  const rhythm = useMemo(() => new Rhythm(12), []);
  useEffect(() => {
    rhythm.setRate(Number(rate));
  }, [rhythm, rate]);
  const alveoli = useCloseUp(CLOSE_UPS.alveoli, models != null);
  const closeUp = view === 'alveoli';

  return (
    <PhysioShell
      title="Lungs"
      subtitle={closeUp ? GAS_KEY : 'Breathing'}
      loading={!models || (closeUp && alveoli.status === 'loading')}
      failed={failed || (closeUp && alveoli.status === 'error')}
      onRetry={failed ? retry : alveoli.retry}
      ar={closeUp ? AR_CLOSE_UP : AR_ORGAN}
      marker={CARD_BODY}
      onPointerMissed={() => setInfo(null)}
      scene={
        models &&
        (closeUp ? (
          alveoli.status === 'ready' && (
            <Suspense fallback={null}>
              <AlveoliScene rhythm={rhythm} labels={labels} onInfo={(part) => setInfo({ ...part, subtitle: 'Air sacs' })} />
            </Suspense>
          )
        ) : (
          <LungsScene organs={models[0]} muscles={models[1]} skeleton={models[2]} rhythm={rhythm} labels={labels} onPick={(key) => setInfo(INFO[key])} />
        ))
      }
    >
      {models && (
        <div className="hud-top">
          <div className="readout glass">
            <LiveTrace rhythm={rhythm} signal={breath} />
            <span>
              <strong>{rate} breaths</strong>a minute
            </span>
          </div>
          {!info && (
            <div className="dock dock--small">
              <SegmentedControl label="Breathing rate" value={rate} options={RATES} onChange={setRate} />
            </div>
          )}
        </div>
      )}
      {models && !info && (
        <div className="hud-bottom">
          <div className="dock">
            <SegmentedControl
              label="View"
              value={view}
              options={[
                { value: 'lungs', label: 'Lungs' },
                { value: 'alveoli', label: 'Air sacs' },
              ]}
              onChange={(next) => {
                setView(next);
                setInfo(null);
              }}
            />
            <span className="dock__sep" />
            <IconButton label={labels ? 'Hide labels' : 'Show labels'} on={labels} onClick={() => setLabels(!labels)}>
              <IconLabel />
            </IconButton>
          </div>
        </div>
      )}
      {info && <InfoSheet info={{ ...info, subtitle: info.subtitle ?? 'Breathing' }} credit={closeUp ? CREDITS.alveoli : CREDITS.zAnatomy} onClose={() => setInfo(null)} />}
    </PhysioShell>
  );
}

interface SceneProps {
  organs: SystemModel;
  muscles: SystemModel;
  skeleton: SystemModel;
  rhythm: Rhythm;
  labels: boolean;
  onPick: (key: string) => void;
}

const AIR_PARTICLES = 48;

function LungsScene({ organs, muscles, skeleton, rhythm, labels, onPick }: SceneProps) {
  const lungs = useMemo(() => buildSubset(organs, pickLungs), [organs]);
  const diaphragm = useMemo(() => buildSubset(muscles, pickDiaphragm), [muscles]);
  const ribs = useMemo(() => buildSubset(skeleton, pickRibCage), [skeleton]);
  useEffect(() => () => [lungs, diaphragm, ribs].forEach((s) => s.geometry.dispose()), [lungs, diaphragm, ribs]);
  const lungLook = useMemo(() => new OrganLook({ roughness: 0.6 }), []);
  const muscleLook = useMemo(() => new OrganLook({ roughness: 0.55 }), []);
  useEffect(() => () => [lungLook, muscleLook].forEach((l) => l.dispose()), [lungLook, muscleLook]);
  const lungRaycast = useMemo(() => createSubsetRaycast(lungs, lungLook), [lungs, lungLook]);
  const diaphragmRaycast = useMemo(() => createSubsetRaycast(diaphragm, muscleLook), [diaphragm, muscleLook]);

  // Lungs grow from a point near their root (upper, inner, back); the diaphragm from its centre.
  useEffect(() => {
    for (const id of [LEFT, RIGHT]) {
      const g = lungs.groups[id];
      if (!g) continue;
      const pivot = new Vector3(g.center.x * 0.35, g.box.max.y - (g.box.max.y - g.box.min.y) * 0.3, g.center.z - (g.box.max.z - g.box.min.z) * 0.15);
      lungLook.setPivot(id, pivot);
    }
    const d = diaphragm.groups[DIAPHRAGM];
    if (d) muscleLook.setPivot(DIAPHRAGM, new Vector3(d.center.x, d.box.max.y, d.center.z));
  }, [lungs, diaphragm, lungLook, muscleLook]);

  // Air path: trachea top → split (carina) → into each lung.
  const air = useMemo(() => {
    const trachea = lungs.groups[AIRWAY];
    const left = lungs.groups[LEFT];
    const right = lungs.groups[RIGHT];
    if (!trachea || !left || !right) return null;
    const top = new Vector3(trachea.center.x, trachea.box.max.y, trachea.center.z);
    const carina = new Vector3(trachea.center.x, left.box.max.y - (left.box.max.y - left.box.min.y) * 0.22, trachea.center.z);
    const into = (g: typeof left) => new Vector3(g.center.x * 0.75, g.center.y, g.center.z);
    return { top, carina, ends: [into(left), into(right)] as [Vector3, Vector3] };
  }, [lungs]);
  const particles = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const stream = useMemo(() => new AirStream(AIR_PARTICLES), []);

  useFrame(({ clock }) => {
    rhythm.tick(clock.elapsedTime * 1000);
    const v = breath(rhythm.cycle);
    const inhaling = rhythm.cycle < 0.4;
    for (const id of [LEFT, RIGHT]) lungLook.setScale(id, 1 + 0.035 * v, 1 + 0.07 * v, 1 + 0.035 * v);
    muscleLook.setScale(DIAPHRAGM, 1, 1 - 0.16 * v, 1);
    muscleLook.setOffset(DIAPHRAGM, 0, -0.022 * v, 0);

    // Air particles move in while breathing in and back out while breathing out.
    const mesh = particles.current;
    if (!mesh || !air) return;
    stream.advance((inhaling ? 1 : -0.67) * (rhythm.perMinute / 12) * 0.006);
    for (let i = 0; i < AIR_PARTICLES; i++) {
      stream.place(i, air, dummy.position);
      dummy.scale.setScalar(0.5 + 0.5 * v);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const frame = frameBox(
    [lungs.bounds.min.x - 0.04, diaphragm.bounds.min.y - 0.02, lungs.bounds.min.z],
    [lungs.bounds.max.x + 0.04, lungs.bounds.max.y + 0.02, lungs.bounds.max.z],
  );

  const specs = useMemo<LabelSpec[]>(() => {
    const list: LabelSpec[] = [];
    const left = lungs.groups[LEFT];
    const right = lungs.groups[RIGHT];
    const trachea = lungs.groups[AIRWAY];
    const d = diaphragm.groups[DIAPHRAGM];
    if (left) list.push({ key: 'left', text: 'Left lung', anchor: [left.center.x + 0.03, left.center.y, left.center.z + 0.02], side: 1, lift: 0 });
    if (right) list.push({ key: 'right', text: 'Right lung', anchor: [right.center.x - 0.03, right.center.y, right.center.z + 0.02], side: -1, lift: 0 });
    if (trachea) list.push({ key: 'airway', text: 'Trachea', anchor: [trachea.center.x, trachea.box.max.y - 0.03, trachea.center.z], side: 1, lift: 0 });
    if (d) list.push({ key: 'diaphragm', text: 'Diaphragm', anchor: [d.center.x - 0.07, d.center.y - 0.01, d.box.max.z - 0.03], side: -1, lift: 0 });
    return spreadLabels(list);
  }, [lungs, diaphragm]);

  const tap = (key: (group: number) => string, subsetGroupOf: Int8Array, model: SystemModel) => (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event) || event.faceIndex == null) return;
    event.stopPropagation();
    haptic();
    const group = subsetGroupOf[pieceAt(model, event.faceIndex)];
    if (group >= 0) onPick(key(group));
  };

  return (
    <>
      <StudioLights />
      <XrayGhost geometry={ribs.geometry} opacity={0.11} />
      <mesh
        geometry={lungs.geometry}
        material={lungLook.material}
        raycast={lungRaycast}
        onClick={tap((g) => (g === LEFT ? 'left' : g === RIGHT ? 'right' : 'airway'), lungs.groupOf, organs)}
      />
      <mesh geometry={diaphragm.geometry} material={muscleLook.material} raycast={diaphragmRaycast} onClick={tap(() => 'diaphragm', diaphragm.groupOf, muscles)} />
      <instancedMesh ref={particles} args={[undefined, undefined, AIR_PARTICLES]} raycast={noRaycast} renderOrder={40}>
        <sphereGeometry args={[0.0032, 8, 6]} />
        <meshBasicMaterial color="#9fdcff" transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      {labels && specs.map((spec) => <Label3D key={spec.key} spec={spec} onTap={() => onPick(spec.key)} />)}
      <CameraRig frame={frame} margin={1.12} minDistance={0.15} />
    </>
  );
}
