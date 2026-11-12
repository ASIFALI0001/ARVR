// Heart: the real Z-Anatomy heart with its valves, coronary vessels and the
// great vessels. It beats in the right order (atria, then ventricles) in step
// with an ECG trace; "Inside" cuts it open to show the chambers and valves.
import { Suspense, use, useEffect, useMemo, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AnimationMixer, Box3, Vector3, type Bone } from 'three';
import { loadGLTF } from '../../three/gltf';
import { haptic, isTap } from '../../three/interaction';
import { IconButton, SegmentedControl } from '../../ui/controls';
import { IconLabel } from '../../ui/icons';
import { pieceAt, type SystemModel } from '../anatomy/atlasModel';
import { CameraRig, Label3D, StudioLights } from '../anatomy/sceneKit';
import { frameBox, spreadLabels, type LabelSpec } from '../anatomy/sceneUtils';
import { InfoSheet, LiveTrace, PhysioShell, type PartInfo } from './common';
import { OrganLook, buildSubset, createSubsetRaycast, type PickGroup } from './organKit';
import { AR_ORGAN, CARD_HEART, CLOSE_UPS, CREDITS, Rhythm, isShot, useCloseUp, usePhysioModels } from './physio';

const HEART = 0; // heart wall, valves, papillary muscles, coronary vessels (they beat together)
const GREAT = 1; // aorta, pulmonary arteries and veins, venae cavae near the heart

const HEART_PARTS = /^Heart$|papillary|leaflet|valve|coronary|^Circumflex artery of heart|interventricular|cardiac vein|vein of left ventricle|^Coronary sinus|posterolateral branch|^Septal branches\?$/;
/** Vessels are trimmed to stumps this far from the heart's centre. */
const KEEP_RADIUS = 0.08;
const GREAT_VESSELS =
  /^Ascending aorta$|^Aortic arch$|^Thoracic aorta$|^Pulmonary arteries$|pulmonary vein|vena cava|^Brachiocephalic trunk$|brachiocephalic vein|common carotid|^(Left|Right) subclavian artery$/;

/** Parts of the vessels system around the heart. */
function pickHeart(model: SystemModel): PickGroup {
  const heart = model.names.indexOf('Heart');
  const i = Array.from(model.name).indexOf(heart);
  const c = new Vector3().fromArray(model.center, Math.max(0, i) * 3);
  return (name, _tissue, piece) => {
    const d = c.distanceTo(new Vector3().fromArray(model.center, piece * 3));
    if ((HEART_PARTS.test(name) && d < 0.09) || (/^(Artery|Vein)$/.test(name) && d < 0.045)) return HEART;
    if (GREAT_VESSELS.test(name) && d < 0.17) return GREAT;
    return null;
  };
}

const RATES = [
  { value: '60', label: 'Calm' },
  { value: '75', label: 'Normal' },
  { value: '150', label: 'Running' },
];

/** 0 → 1 → 0 between a and b (in a cycle 0…1). */
function bump(c: number, a: number, b: number): number {
  if (c < a || c > b) return 0;
  const s = Math.sin((Math.PI * (c - a)) / (b - a));
  return s * s;
}
const atria = (c: number) => bump(c, 0, 0.12);
const ventricles = (c: number) => bump(c, 0.14, 0.42);
/** A textbook ECG: P wave, QRS complex, T wave. */
const ecg = (c: number) =>
  0.3 + 0.1 * bump(c, 0.02, 0.1) - 0.07 * bump(c, 0.125, 0.14) + 0.66 * bump(c, 0.135, 0.165) - 0.13 * bump(c, 0.16, 0.18) + 0.17 * bump(c, 0.3, 0.44);

const HEART_INFO: PartInfo = {
  title: 'Heart',
  text: 'A muscular pump about the size of a fist. The right side sends blood to the lungs, the stronger left side sends it around the body.',
  facts: ['It beats about 100,000 times a day.', 'The “lub-dub” you hear is the valves closing.'],
};

function infoFor(name: string): PartInfo {
  if (/atrioventricular valve/.test(name) && /right/.test(name)) return { title: 'Tricuspid valve', text: 'Three flaps between the right atrium and the right ventricle. They close when the ventricle squeezes, so blood cannot flow back.' };
  if (/atrioventricular valve/.test(name)) return { title: 'Mitral valve', text: 'Two flaps between the left atrium and the left ventricle. They close when the ventricle squeezes, so blood cannot flow back.' };
  if (/pulmonary valve/.test(name)) return { title: 'Pulmonary valve', text: 'Three half-moon flaps at the start of the pulmonary artery. They stop blood from falling back into the right ventricle.' };
  if (/leaflet/.test(name)) return { title: 'Aortic valve', text: 'Three half-moon flaps at the start of the aorta. They stop blood from falling back into the left ventricle.' };
  if (/papillary/.test(name)) return { title: 'Papillary muscles', text: 'Small muscles inside the ventricles. Through thin tendon cords they hold the valve flaps, so the flaps cannot flip backwards.' };
  if (/coronary|interventricular|Circumflex|branch/.test(name)) return { title: 'Coronary arteries', text: 'Small arteries on the surface that feed the heart muscle itself. A blocked one causes a heart attack.' };
  if (/cardiac vein|Coronary sinus|vein of left ventricle|^Vein$/.test(name)) return { title: 'Cardiac veins', text: 'They collect the used blood from the heart muscle and empty it into the right atrium.' };
  if (/aorta|Aortic/.test(name)) return { title: 'Aorta', text: 'The body’s main artery. The left ventricle pumps oxygen-rich blood into it, about 70 ml with every beat.' };
  if (/Pulmonary arteries/.test(name)) return { title: 'Pulmonary artery', text: 'Carries oxygen-poor blood from the right ventricle to the lungs. That is why it is blue here, although it is an artery.' };
  if (/pulmonary vein/.test(name)) return { title: 'Pulmonary veins', text: 'Four veins that bring oxygen-rich blood from the lungs back to the left atrium.' };
  if (/vena cava/.test(name)) return { title: 'Venae cavae', text: 'The two largest veins. They return oxygen-poor blood from the body to the right atrium.' };
  if (/carotid|subclavian|Brachiocephalic/.test(name)) return { title: name.replace(/ \((left|right)\)$/, ''), text: 'Branches of the aortic arch that carry blood to the head and arms.' };
  return HEART_INFO;
}

const CHAMBER_INFO: Record<string, PartInfo> = {
  ra: { title: 'Right atrium', text: 'Collects oxygen-poor blood from the body through the venae cavae and passes it down to the right ventricle.' },
  rv: { title: 'Right ventricle', text: 'Pumps oxygen-poor blood through the pulmonary valve to the lungs.' },
  la: { title: 'Left atrium', text: 'Collects oxygen-rich blood from the lungs through the four pulmonary veins.' },
  lv: { title: 'Left ventricle', text: 'The strongest chamber. It pumps oxygen-rich blood into the aorta and around the whole body; its wall is about three times thicker than the right ventricle’s.' },
};

type View = 'outside' | 'inside';

export default function HeartModule() {
  const { models, failed, retry } = usePhysioModels(['vessels']);
  const [rate, setRate] = useState('75');
  const [view, setView] = useState<View>('outside');
  const [labels, setLabels] = useState(() => !isShot());
  const [info, setInfo] = useState<PartInfo | null>(null);
  const rhythm = useMemo(() => new Rhythm(75), []);
  useEffect(() => {
    rhythm.setRate(Number(rate));
  }, [rhythm, rate]);
  const cutHeart = useCloseUp(CLOSE_UPS.heart, models != null);
  const closeUp = view === 'inside';

  return (
    <PhysioShell
      title="Heart"
      subtitle={closeUp ? 'Inside the heart' : 'Beating heart'}
      loading={!models || (closeUp && cutHeart.status === 'loading')}
      failed={failed || (closeUp && cutHeart.status === 'error')}
      onRetry={failed ? retry : cutHeart.retry}
      ar={AR_ORGAN}
      marker={CARD_HEART}
      onPointerMissed={() => setInfo(null)}
      scene={
        models &&
        (view === 'outside' ? (
          <HeartScene vessels={models[0]} rhythm={rhythm} labels={labels} onInfo={setInfo} />
        ) : (
          cutHeart.status === 'ready' && (
            <Suspense fallback={null}>
              <CutHeart rhythm={rhythm} labels={labels} onInfo={setInfo} />
            </Suspense>
          )
        ))
      }
    >
      {models && (
        <div className="hud-top">
          <div className="readout glass">
            <LiveTrace rhythm={rhythm} signal={ecg} color="#ff8d7a" />
            <span>
              <strong>{rate} bpm</strong>heart rate
            </span>
          </div>
          {!info && (
            <div className="dock dock--small">
              <SegmentedControl label="Heart rate" value={rate} options={RATES} onChange={setRate} />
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
                { value: 'outside', label: 'Outside' },
                { value: 'inside', label: 'Cut open' },
              ]}
              onChange={setView}
            />
            <span className="dock__sep" />
            <IconButton label={labels ? 'Hide labels' : 'Show labels'} on={labels} onClick={() => setLabels(!labels)}>
              <IconLabel />
            </IconButton>
          </div>
        </div>
      )}
      {info && <InfoSheet info={{ ...info, subtitle: info.subtitle ?? 'Heart' }} credit={closeUp ? CREDITS.heart : CREDITS.zAnatomy} onClose={() => setInfo(null)} />}
    </PhysioShell>
  );
}

interface SceneProps {
  vessels: SystemModel;
  rhythm: Rhythm;
  labels: boolean;
  onInfo: (info: PartInfo) => void;
}

function HeartScene({ vessels, rhythm, labels, onInfo }: SceneProps) {
  const [shot] = useState(isShot);
  const subset = useMemo(() => buildSubset(vessels, pickHeart(vessels)), [vessels]);
  useEffect(() => () => subset.geometry.dispose(), [subset]);
  const look = useMemo(() => new OrganLook({ roughness: 0.45 }), []);
  useEffect(() => () => look.dispose(), [look]);
  const raycast = useMemo(() => createSubsetRaycast(subset, look), [subset, look]);

  // Landmarks from the model itself: the valves sit between the atria and the ventricles.
  const marks = useMemo(() => {
    const at = (pattern: RegExp) => {
      const hits = subset.pieces.filter((i) => pattern.test(vessels.names[vessels.name[i]]));
      const p = new Vector3();
      for (const i of hits) p.add(new Vector3().fromArray(vessels.center, i * 3));
      return hits.length ? p.divideScalar(hits.length) : null;
    };
    const heart = subset.groups[HEART];
    const center = heart ? heart.center.clone() : new Vector3(0, 1.28, 0.01);
    const tricuspid = at(/of right atrioventricular valve/) ?? center.clone().add(new Vector3(-0.02, 0, 0.01));
    const mitral = at(/of left atrioventricular valve/) ?? center.clone().add(new Vector3(0.02, 0, -0.01));
    const aortic = at(/coronary leaflet|^Non-coronary leaflet/) ?? center;
    const pulmonary = at(/leaflet of pulmonary valve/) ?? center;
    return { center, tricuspid, mitral, aortic, pulmonary, splitY: (tricuspid.y + mitral.y) / 2 };
  }, [subset, vessels]);

  useEffect(() => {
    look.setPivot(HEART, marks.center);
    look.setPivot(GREAT, marks.center);
    look.setKeep(marks.center, KEEP_RADIUS); // the great vessels end in short stumps
    look.setCut(true); // and their cut ends (and the opened heart) look solid
  }, [look, marks]);

  useFrame(({ clock }) => {
    rhythm.tick(clock.elapsedTime * 1000);
    const c = rhythm.cycle;
    look.setBeat(HEART, marks.splitY, 0.05 * atria(c), 0.075 * ventricles(c));
    const surge = 1 + 0.012 * ventricles((c - 0.04 + 1) % 1); // the arteries swell a moment later
    look.setScale(GREAT, surge);
  });

  const c = marks.center;
  const r = KEEP_RADIUS * 0.85;
  const frame = frameBox([c.x - r, c.y - r * 0.75, c.z - r], [c.x + r, c.y + r, c.z + r]);

  const specs = useMemo<LabelSpec[]>(() => {
    const named = (pattern: RegExp) => subset.pieces.find((i) => pattern.test(vessels.names[vessels.name[i]]));
    const piece = (pattern: RegExp, text: string, key: string, side: 1 | -1): LabelSpec | null => {
      const i = named(pattern);
      return i == null ? null : { key, text, anchor: [vessels.center[i * 3], vessels.center[i * 3 + 1], vessels.center[i * 3 + 2]], side, lift: 0 };
    };
    const list = [
      piece(/^Ascending aorta$/, 'Aorta', 'name:Ascending aorta', 1),
      piece(/^Pulmonary arteries$/, 'Pulmonary artery', 'name:Pulmonary arteries', 1),
      piece(/^Superior vena cava$/, 'Superior\nvena cava', 'name:Superior vena cava', -1),
      piece(/^Inferior vena cava$/, 'Inferior\nvena cava', 'name:Inferior vena cava', -1),
      piece(/^Anterior interventricular artery/, 'Coronary\nartery', 'name:Anterior interventricular artery', 1),
    ];
    return spreadLabels(list.filter((spec): spec is LabelSpec => !!spec));
  }, [subset, vessels]);

  const openLabel = (key: string) => {
    if (CHAMBER_INFO[key]) onInfo({ ...CHAMBER_INFO[key], subtitle: 'Chambers of the heart' });
    else if (key === 'valve:tricuspid') onInfo(infoFor('Septal leaflet of right atrioventricular valve'));
    else if (key === 'valve:mitral') onInfo(infoFor('Posterior leaflet of left atrioventricular valve'));
    else onInfo(infoFor(key.replace(/^name:/, '')));
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event) || event.faceIndex == null) return;
    event.stopPropagation();
    haptic();
    onInfo(infoFor(vessels.names[vessels.name[pieceAt(vessels, event.faceIndex)]]));
  };

  return (
    <>
      <StudioLights />
      <mesh geometry={subset.geometry} material={look.material} raycast={raycast} onClick={handleClick} />
      {labels && specs.map((spec) => <Label3D key={spec.key} spec={spec} onTap={() => openLabel(spec.key)} />)}
      <CameraRig frame={frame} margin={shot ? 1.2 : 1.75} minDistance={0.08} />
    </>
  );
}

// ---------------------------------------------------------------- cut-open heart

const CUT_HEART_HEIGHT = 0.14; // metres, shown at about real size

/** Label anchors from the model's own skeleton joints (they sit in the chambers and valves). */
const JOINT_LABELS: Array<{ key: string; text: string; joints: RegExp }> = [
  { key: 'ra', text: 'Right atrium', joints: /^right_atrium_jnt/ },
  { key: 'la', text: 'Left atrium', joints: /^left_atrium_jnt/ },
  { key: 'valve:tricuspid', text: 'Tricuspid valve', joints: /tricuspid_valve_jnt/ },
  { key: 'valve:mitral', text: 'Mitral valve', joints: /mitral_valve_jnt/ },
  { key: 'valve:aortic', text: 'Aortic valve', joints: /^aortic_valve_0\d_jnt/ },
  { key: 'valve:pulmonary', text: 'Pulmonary valve', joints: /pulmonary_valve_jnt/ },
];

const VALVE_INFO: Record<string, PartInfo> = {
  'valve:tricuspid': infoFor('Septal leaflet of right atrioventricular valve'),
  'valve:mitral': infoFor('Posterior leaflet of left atrioventricular valve'),
  'valve:aortic': infoFor('Right coronary leaflet'),
  'valve:pulmonary': infoFor('Right semilunar leaflet of pulmonary valve'),
};

function CutHeart({ rhythm, labels, onInfo }: { rhythm: Rhythm; labels: boolean; onInfo: (info: PartInfo) => void }) {
  const [shot] = useState(isShot);
  const gltf = use(loadGLTF(CLOSE_UPS.heart));
  const { scene, animations } = gltf;

  // Size and centre it, and find the label anchors (in the same space).
  const layout = useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(scene, true);
    const size = box.getSize(new Vector3());
    const scale = CUT_HEART_HEIGHT / size.y;
    const center = box.getCenter(new Vector3());
    const place = (p: Vector3) => p.sub(center).multiplyScalar(scale);
    const joints: Array<{ name: string; at: Vector3 }> = [];
    scene.traverse((o) => {
      if ((o as Bone).isBone) joints.push({ name: o.name, at: place(o.getWorldPosition(new Vector3())) });
    });
    const half = size.multiplyScalar(scale / 2);
    const specs = JOINT_LABELS.map(({ key, text, joints: pattern }) => {
      const hits = joints.filter((j) => pattern.test(j.name));
      if (!hits.length) return null;
      const at = hits.reduce((p, j) => p.add(j.at), new Vector3()).divideScalar(hits.length);
      return { key, text, anchor: at.toArray() as [number, number, number], side: (at.x >= 0 ? 1 : -1) as 1 | -1, lift: 0 };
    }).filter((spec): spec is LabelSpec => !!spec);
    return { scale, offset: center.multiplyScalar(-scale), half, joints, specs: spreadLabels(specs) };
  }, [scene]);

  // The beat follows the same rhythm as the ECG trace (the clip is one beat long).
  const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
  useEffect(() => {
    const clip = animations[0];
    if (clip) mixer.clipAction(clip).play();
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
    };
  }, [mixer, animations, scene]);
  useFrame(({ clock }) => {
    rhythm.tick(clock.elapsedTime * 1000);
    const clip = animations[0];
    if (clip) mixer.setTime(rhythm.cycle * clip.duration);
  });

  const tapInfo = (key: string): PartInfo => (key.startsWith('valve:') ? VALVE_INFO[key] : { ...CHAMBER_INFO[key], subtitle: 'Chambers of the heart' });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event)) return;
    event.stopPropagation();
    haptic();
    // The nearest labelled joint says which part was tapped.
    // Into the space of the label anchors (the scene's own space; it is moved and scaled in AR).
    const frame = event.eventObject.parent;
    const local = frame ? frame.worldToLocal(event.point.clone()) : event.point;
    let best = layout.specs[0];
    let bestDistance = Infinity;
    for (const spec of layout.specs) {
      const d = local.distanceTo(new Vector3(...spec.anchor));
      if (d < bestDistance) {
        bestDistance = d;
        best = spec;
      }
    }
    onInfo(best ? tapInfo(best.key) : HEART_INFO);
  };

  const { half } = layout;
  const frame = frameBox([-half.x, -half.y, -half.z], [half.x, half.y, half.z]);
  return (
    <>
      <StudioLights intensity={1.1} />
      <group position={layout.offset} scale={layout.scale} onClick={handleClick}>
        <primitive object={scene} />
      </group>
      {labels &&
        layout.specs.map((spec) => (
          <Label3D key={spec.key} spec={spec} onTap={() => onInfo(tapInfo(spec.key))} />
        ))}
      <CameraRig frame={frame} margin={shot ? 1.15 : 1.7} minDistance={0.06} />
    </>
  );
}
