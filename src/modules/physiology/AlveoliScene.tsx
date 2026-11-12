// Close-up of the air sacs (alveoli) at the end of a bronchiole, wrapped in blood
// vessels (odesypt's model, CC BY 4.0). The sacs swell with each breath. Breathing
// in, oxygen streams down the bronchiole into the sacs; breathing out, carbon
// dioxide streams back out. The gas moves with the lung volume on the breath curve.
import { use, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Box3, Line3, Object3D, Vector3, type InstancedMesh } from 'three';
import { loadGLTF } from '../../three/gltf';
import { haptic, isTap } from '../../three/interaction';
import { CameraRig, Label3D, StudioLights } from '../anatomy/sceneKit';
import { frameBox, noRaycast, type LabelSpec } from '../anatomy/sceneUtils';
import type { PartInfo } from './common';
import { GAS_COLORS, GasStream, type GasPath } from './gasStream';
import { CLOSE_UPS, breath, isShot, type Rhythm } from './physio';

// Landmarks of the model in metres, measured once from its geometry (cluster centres)
// and texture colours (front-facing airway, vessel and sac points).
const PATH: GasPath = {
  opening: new Vector3(-0.12, 0.1, 0.008),
  fork: new Vector3(-0.022, 0.02, 0.008),
  sacs: [new Vector3(0.062, 0.088, -0.004), new Vector3(0.101, 0.004, -0.009), new Vector3(0.054, -0.088, 0.012)],
  spread: 0.022,
};
const BRONCHIOLE = new Line3(PATH.opening, PATH.fork);
const PARTICLES = 96;

const INFO: Record<string, PartInfo> = {
  alveoli: {
    title: 'Alveoli',
    text: 'Tiny air sacs at the end of the smallest airways, in bunches like grapes. Oxygen passes from the air inside them into the blood, and carbon dioxide passes from the blood into the air, to be breathed out.',
    facts: ['Your lungs have about 300 to 500 million alveoli.', 'Their walls are only one cell thick.'],
  },
  bronchiole: {
    title: 'Bronchiole',
    text: 'One of the smallest airways, thinner than a hair. It carries air in and out of a bunch of air sacs.',
  },
  vessels: {
    title: 'Blood vessels',
    text: 'Blue vessels bring blood that is low in oxygen from the heart. Around the air sacs they split into a net of capillaries, pick up oxygen and leave red, rich in oxygen, on their way back to the heart.',
    facts: ['A red blood cell crosses the capillaries around an air sac in less than a second.'],
  },
};

// Labels sit in the empty corners of the front view.
const LABELS: LabelSpec[] = [
  { key: 'bronchiole', text: 'Bronchiole', anchor: [-0.088, 0.072, 0.02], side: 1, lift: 0.035 },
  { key: 'vessels', text: 'Blood vessels', anchor: [-0.05, -0.002, 0.027], side: -1, lift: -0.035 },
  { key: 'alveoli', text: 'Alveoli (air sacs)', anchor: [0.03, -0.082, 0.055], side: -1, lift: -0.012 },
];

const tmp = new Vector3();
/** Which part a tapped point is: on the airway, in a sac cluster, or else a vessel. */
function partAt(point: Vector3): string {
  if (BRONCHIOLE.closestPointToPoint(point, true, tmp).distanceTo(point) < 0.02) return 'bronchiole';
  return PATH.sacs.some((s) => s.distanceTo(point) < 0.06) ? 'alveoli' : 'vessels';
}

const fadeIn = (u: number, over = 0.1) => Math.min(1, u / over);

export function AlveoliScene({ rhythm, labels, onInfo }: { rhythm: Rhythm; labels: boolean; onInfo: (info: PartInfo) => void }) {
  const [shot] = useState(isShot);
  const scene = use(loadGLTF(CLOSE_UPS.alveoli)).scene;
  const frame = useMemo(() => {
    const box = new Box3().setFromObject(scene);
    return frameBox(box.min.toArray() as [number, number, number], box.max.toArray() as [number, number, number]);
  }, [scene]);

  const stream = useMemo(() => new GasStream(PARTICLES, PATH), []);
  const oxygen = useRef<InstancedMesh>(null);
  const carbon = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(({ clock }) => {
    rhythm.tick(clock.elapsedTime * 1000);
    const c = rhythm.cycle;
    const volume = breath(c);
    const swell = 1 + 0.045 * volume;
    scene.scale.setScalar(swell);
    const o2 = oxygen.current;
    const co2 = carbon.current;
    if (!o2 || !co2) return;
    const inhaling = c < 0.4;
    for (let i = 0; i < PARTICLES; i++) {
      // The gas sits as far in as the lungs are full: in on the way in, out on the way out.
      const u = stream.place(i, volume, dummy.position);
      dummy.position.multiplyScalar(swell);
      // Oxygen: appears at the opening, fades into the sacs (into the blood).
      dummy.scale.setScalar(inhaling ? fadeIn(u) * (1 - Math.max(0, (u - 0.8) / 0.2)) : 0);
      dummy.updateMatrix();
      o2.setMatrixAt(i, dummy.matrix);
      // Carbon dioxide: leaves the sacs, fades as it goes out of the opening.
      dummy.scale.setScalar(inhaling ? 0 : fadeIn(1 - u) * fadeIn(u, 0.15));
      dummy.updateMatrix();
      co2.setMatrixAt(i, dummy.matrix);
    }
    o2.instanceMatrix.needsUpdate = true;
    co2.instanceMatrix.needsUpdate = true;
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event)) return;
    event.stopPropagation();
    haptic();
    onInfo(INFO[partAt(scene.worldToLocal(event.point.clone()))]);
  };

  return (
    <>
      <StudioLights intensity={1.1} />
      <primitive object={scene} onClick={handleClick} />
      {/* Drawn over the model, so the gas shows inside the airway and the sacs. */}
      <instancedMesh ref={oxygen} args={[undefined, undefined, PARTICLES]} raycast={noRaycast} renderOrder={40} frustumCulled={false}>
        <sphereGeometry args={[0.0029, 10, 8]} />
        <meshBasicMaterial color={GAS_COLORS.oxygen} transparent opacity={0.92} depthTest={false} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={carbon} args={[undefined, undefined, PARTICLES]} raycast={noRaycast} renderOrder={40} frustumCulled={false}>
        <sphereGeometry args={[0.0029, 10, 8]} />
        <meshBasicMaterial color={GAS_COLORS.carbonDioxide} transparent opacity={0.92} depthTest={false} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      {labels && LABELS.map((spec) => <Label3D key={spec.key} spec={spec} onTap={() => onInfo(INFO[spec.key])} />)}
      <CameraRig frame={frame} margin={shot ? 1.0 : 1.08} minDistance={0.05} />
    </>
  );
}
