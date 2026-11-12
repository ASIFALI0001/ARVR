// Brain: the real Z-Anatomy brain. "Lobes" groups the gyri into lobes with
// muted textbook colours (tap one to learn what it does, split the halves);
// "Inside" turns the cortex into glass and shows the deep parts.
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Vector3 } from 'three';
import { haptic, isTap } from '../../three/interaction';
import { IconButton, SegmentedControl } from '../../ui/controls';
import { IconLabel, IconSplit } from '../../ui/icons';
import { pieceAt, type SystemModel } from '../anatomy/atlasModel';
import { CameraRig, Label3D, StudioLights, XrayGhost } from '../anatomy/sceneKit';
import { frameBox, spreadLabels, type LabelSpec } from '../anatomy/sceneUtils';
import { InfoSheet, PhysioShell, type PartInfo } from './common';
import { NeuronScene } from './NeuronScene';
import { AR_BRAIN, AR_CLOSE_UP, CARD_BRAIN, CLOSE_UPS, CREDITS, isShot, useCloseUp, usePhysioModels } from './physio';
import { OrganLook, buildSubset, createSubsetRaycast, rules, type OrganSubset } from './organKit';

const FRONTAL = 0;
const MOTOR = 1;
const SENSORY = 2;
const PARIETAL = 3;
const TEMPORAL = 4;
const OCCIPITAL = 5;
const LIMBIC = 6;
const CEREBELLUM = 7;
const BRAINSTEM = 8;
const DEEP = 9;
const VENTRICLES = 10;
const CALLOSUM = 11;
const WHITE = 12;

const pickBrain = rules([
  [/^Precentral gyrus/, MOTOR],
  [/^Postcentral gyrus/, SENSORY],
  [/frontal gyrus|frontal pole|^Orbital part|^Paracentral/, FRONTAL],
  [/parietal lobule|^Supramarginal|^Angular gyrus|^Precuneus/, PARIETAL],
  [/temporal gyrus|^Temporal operculum|^Occipitotemporal|^Parahippocampal|temporal pole/, TEMPORAL],
  [/^Occipital lobe|cuneus|^Lingual gyrus|occipital pole/, OCCIPITAL],
  [/^Insula|^Cingulate gyrus/, LIMBIC],
  [/^Cerebellum|cerebellar peduncle/, CEREBELLUM],
  [/^(Pons|Midbrain|Medulla oblongata|Interpeduncular fossa)/, BRAINSTEM],
  [/^(Thalamus|Hypothalamus|Hippocampus|Amygdaloid body|Caudate nucleus|Putamen|Globus pallidus|Fornix|Internal capsule|Septal|Mamillary|Stria)/, DEEP],
  [/ventricle|^Aqueduct of midbrain|^Central canal|^Choroid plexus/, VENTRICLES],
  [/^Corpus callosum|commissure/, CALLOSUM],
  [/^White matter of telencephalon/, WHITE],
]);

// Muted textbook colours: distinct, but calm.
const LOBE_COLORS: Partial<Record<number, string>> = {
  [FRONTAL]: '#7f9fd6',
  [MOTOR]: '#d98a7e',
  [SENSORY]: '#dcb07c',
  [PARIETAL]: '#cdc286',
  [TEMPORAL]: '#86b99b',
  [OCCIPITAL]: '#c48fb4',
  [LIMBIC]: '#a597c9',
  [CEREBELLUM]: '#9fb6c9',
  [BRAINSTEM]: '#d7c3b2',
  [WHITE]: '#b8aba1',
};

const CORTEX = [FRONTAL, MOTOR, SENSORY, PARIETAL, TEMPORAL, OCCIPITAL, LIMBIC, WHITE];
const INSIDE = [DEEP, VENTRICLES, CALLOSUM, BRAINSTEM, CEREBELLUM];

const GROUP_INFO: Record<number, PartInfo> = {
  [FRONTAL]: {
    title: 'Frontal lobe',
    text: 'Plans, decides and controls behaviour and personality. Broca’s area, usually on the left side, puts words together when you speak.',
    facts: ['It is the last part of the brain to finish developing, in your mid-twenties.'],
  },
  [MOTOR]: {
    title: 'Motor cortex',
    text: 'A strip at the back of the frontal lobe that sends the signals that move your muscles. Each part controls one body part; the hands and the face get the most space.',
    facts: ['The left side moves the right half of the body, and the other way round.'],
  },
  [SENSORY]: {
    title: 'Sensory cortex',
    text: 'A strip at the front of the parietal lobe that receives touch, pain, pressure and temperature from the whole body.',
    facts: ['Your fingertips and lips have the largest areas because they are the most sensitive.'],
  },
  [PARIETAL]: {
    title: 'Parietal lobe',
    text: 'Combines the senses into one picture, judges space and distance, and helps with reading and maths.',
  },
  [TEMPORAL]: {
    title: 'Temporal lobe',
    text: 'Hearing, memory and understanding language. Wernicke’s area, usually on the left side, makes sense of the words you hear.',
  },
  [OCCIPITAL]: {
    title: 'Occipital lobe',
    text: 'The vision centre: it turns the signals from your eyes into the pictures you see.',
    facts: ['A hard bump on the back of the head can make you “see stars” because it shakes this lobe.'],
  },
  [LIMBIC]: {
    title: 'Insula and cingulate gyrus',
    text: 'Deep parts of the cortex involved in emotions, pain and the feeling of what is happening inside your body.',
  },
  [CEREBELLUM]: {
    title: 'Cerebellum',
    text: 'The “little brain” coordinates balance and smooth, precise movement, like riding a bike or writing.',
    facts: ['It holds more than half of the brain’s nerve cells.'],
  },
  [BRAINSTEM]: {
    title: 'Brainstem',
    text: 'Connects the brain to the spinal cord and runs automatic jobs: breathing, heart rate, swallowing and sleep.',
  },
  [DEEP]: {
    title: 'Deep brain structures',
    text: 'The thalamus relays the senses to the cortex, the hypothalamus controls hormones and body temperature, the hippocampus stores new memories and the amygdala handles fear.',
  },
  [VENTRICLES]: {
    title: 'Ventricles',
    text: 'Linked spaces filled with cerebrospinal fluid, which cushions the brain and carries away waste.',
    facts: ['About half a litre of this fluid is made every day.'],
  },
  [CALLOSUM]: {
    title: 'Corpus callosum',
    text: 'A thick bridge of about 200 million nerve fibres that lets the two halves of the brain work together.',
  },
  [WHITE]: {
    title: 'White matter',
    text: 'Nerve fibres wrapped in fatty myelin that connect the different areas of the brain.',
  },
};

type View = 'lobes' | 'inside' | 'neuron';

/** How far each half moves out when the brain is split (metres). */
const SPLIT = 0.035;

// In the side view the face is on the left of the screen (-1) and the back of the head on the right (+1).
// (Motor and sensory cortex are tappable but not labelled, to keep the view calm.)
const LOBE_LABELS: Array<[number, string, 1 | -1]> = [
  [FRONTAL, 'Frontal lobe', -1],
  [TEMPORAL, 'Temporal lobe', -1],
  [BRAINSTEM, 'Brainstem', -1],
  [PARIETAL, 'Parietal lobe', 1],
  [OCCIPITAL, 'Occipital lobe', 1],
  [CEREBELLUM, 'Cerebellum', 1],
];
const INSIDE_LABELS: Array<[RegExp, string, 1 | -1]> = [
  [/^Corpus callosum$/, 'Corpus callosum', -1],
  [/^Caudate nucleus \(left\)$/, 'Caudate nucleus', -1],
  [/^Lateral ventricle \(left\)$/, 'Ventricles', -1],
  [/^Pons \(left\)$/, 'Brainstem', -1],
  [/^Thalamus \(left\)$/, 'Thalamus', 1],
  [/^Hippocampus \(left\)$/, 'Hippocampus', 1],
  [/^Cerebellum \(left\)$/, 'Cerebellum', 1],
];

export default function BrainModule() {
  const { models, failed, retry } = usePhysioModels(['nerves']);
  const [view, setView] = useState<View>('lobes');
  const [split, setSplit] = useState(false);
  const [labels, setLabels] = useState(() => !isShot());
  const [picked, setPicked] = useState<number | null>(null);
  const [cellInfo, setCellInfo] = useState<PartInfo | null>(null);
  const info = view === 'neuron' ? cellInfo : picked == null ? null : { ...GROUP_INFO[picked], subtitle: 'Brain' };
  const close = () => {
    setPicked(null);
    setCellInfo(null);
  };
  const neuron = useCloseUp(CLOSE_UPS.neuron, models != null);
  const closeUp = view === 'neuron';

  return (
    <PhysioShell
      title="Brain"
      subtitle={SUBTITLES[view]}
      loading={!models || (closeUp && neuron.status === 'loading')}
      failed={failed || (closeUp && neuron.status === 'error')}
      onRetry={failed ? retry : neuron.retry}
      ar={closeUp ? AR_CLOSE_UP : AR_BRAIN}
      marker={CARD_BRAIN}
      onPointerMissed={close}
      scene={
        models &&
        (closeUp ? (
          neuron.status === 'ready' && (
            <Suspense fallback={null}>
              <NeuronScene labels={labels} onInfo={(part) => setCellInfo({ ...part, subtitle: 'A nerve cell' })} />
            </Suspense>
          )
        ) : (
          <BrainScene nerves={models[0]} view={view} split={split} labels={labels} selected={picked ?? -1} onPick={setPicked} />
        ))
      }
    >
      {models && !info && (
        <div className="hud-bottom">
          <div className="dock">
            <SegmentedControl
              label="View"
              value={view}
              options={[
                { value: 'lobes', label: 'Lobes' },
                { value: 'inside', label: 'Inside' },
                { value: 'neuron', label: 'Neuron' },
              ]}
              onChange={(next) => {
                setView(next);
                setSplit(false);
                close();
              }}
            />
            <span className="dock__sep" />
            {view === 'lobes' && (
              <IconButton label={split ? 'Join the halves' : 'Split the halves'} on={split} onClick={() => setSplit(!split)}>
                <IconSplit />
              </IconButton>
            )}
            <IconButton label={labels ? 'Hide labels' : 'Show labels'} on={labels} onClick={() => setLabels(!labels)}>
              <IconLabel />
            </IconButton>
          </div>
        </div>
      )}
      {info && <InfoSheet info={info} credit={closeUp ? CREDITS.neuron : CREDITS.zAnatomy} onClose={close} />}
    </PhysioShell>
  );
}

const SUBTITLES: Record<View, string> = {
  lobes: 'Lobes and what they do',
  inside: 'Inside the brain',
  neuron: 'A nerve cell firing',
};

interface SceneProps {
  nerves: SystemModel;
  view: View;
  split: boolean;
  labels: boolean;
  selected: number;
  onPick: (group: number) => void;
}

function BrainScene({ nerves, view, split, labels, selected, onPick }: SceneProps) {
  const [shot] = useState(isShot);
  const lobes = useMemo(() => buildSubset(nerves, (name, tissue, piece) => onlyGroups(pickBrain(name, tissue, piece), [...CORTEX, CEREBELLUM, BRAINSTEM]), LOBE_COLORS), [nerves]);
  const inside = useMemo(() => buildSubset(nerves, (name, tissue, piece) => onlyGroups(pickBrain(name, tissue, piece), INSIDE)), [nerves]);
  const glass = useMemo(() => buildSubset(nerves, (name, tissue, piece) => onlyGroups(pickBrain(name, tissue, piece), CORTEX.filter((g) => g !== WHITE))), [nerves]);
  useEffect(() => () => [lobes, inside, glass].forEach((s) => s.geometry.dispose()), [lobes, inside, glass]);

  const lobeLook = useMemo(() => new OrganLook({ roughness: 0.6 }), []);
  const insideLook = useMemo(() => new OrganLook({ roughness: 0.5 }), []);
  useEffect(() => () => [lobeLook, insideLook].forEach((l) => l.dispose()), [lobeLook, insideLook]);
  const lobeRaycast = useMemo(() => createSubsetRaycast(lobes, lobeLook), [lobes, lobeLook]);
  const insideRaycast = useMemo(() => createSubsetRaycast(inside, insideLook), [inside, insideLook]);

  // Split the hemispheres smoothly; glow the selected group.
  useFrame(({ clock }, delta) => {
    const k = 1 - Math.exp(-delta * 5);
    const target = split ? SPLIT : 0;
    for (const look of [lobeLook, insideLook]) {
      look.setSplit(look.splitAmount + (target - look.splitAmount) * k);
      for (let g = 0; g <= WHITE; g++) {
        const on = g === selected;
        look.easeGlow(g, on ? 0.12 + 0.08 * Math.sin(clock.elapsedTime * 4) : 0, k);
        look.easeFade(g, selected >= 0 && !on ? 0.45 : 0, k);
      }
    }
  });

  // Split: the halves move apart along the side view's line of sight, so the camera turns towards
  // the front and frames the near (left) half; the other half and the gap show beside it.
  const { min, max } = lobes.bounds;
  const frame = split ? frameBox([SPLIT, min.y, min.z], [max.x + SPLIT, max.y, max.z]) : frameBox(min.toArray() as [number, number, number], max.toArray() as [number, number, number]);

  const specs = useMemo(() => (view === 'lobes' ? lobeLabels(lobes) : insideLabels(inside)), [view, lobes, inside]);

  const handleClick = (s: OrganSubset) => (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event) || event.faceIndex == null) return;
    event.stopPropagation();
    haptic();
    const group = s.groupOf[pieceAt(nerves, event.faceIndex)];
    if (group >= 0) onPick(group);
  };

  return (
    <>
      <StudioLights />
      {view === 'lobes' ? (
        <mesh geometry={lobes.geometry} material={lobeLook.material} raycast={lobeRaycast} onClick={handleClick(lobes)} />
      ) : (
        <>
          <mesh geometry={inside.geometry} material={insideLook.material} raycast={insideRaycast} onClick={handleClick(inside)} />
          <XrayGhost geometry={glass.geometry} opacity={0.12} />
        </>
      )}
      {labels && specs.map((spec) => <Label3D key={`${view}-${spec.key}`} spec={withSplit(spec, split)} onTap={() => onPick(Number(spec.key.split(':')[0]))} />)}
      <CameraRig frame={frame} view={split ? 'angled' : 'left'} margin={shot ? 1.12 : 1.9} minDistance={0.06} />
    </>
  );
}

const onlyGroups = (group: number | null, keep: number[]) => (group != null && keep.includes(group) ? group : null);

/** Labels on the left hemisphere (it faces the camera in the side view). */
function lobeLabels(subset: OrganSubset): LabelSpec[] {
  const { model } = subset;
  const specs: LabelSpec[] = [];
  for (const [group, text, side] of LOBE_LABELS) {
    const g = subset.groups[group];
    if (!g) continue;
    const p = new Vector3();
    let n = 0;
    for (const i of g.pieces) {
      if (model.center[i * 3] < -0.005) continue; // left hemisphere (+x) and the midline only
      p.x += model.center[i * 3];
      p.y += model.center[i * 3 + 1];
      p.z += model.center[i * 3 + 2];
      n++;
    }
    if (!n) continue;
    p.divideScalar(n);
    specs.push({ key: `${group}:${text}`, text, anchor: [p.x, p.y, p.z], side, lift: 0 });
  }
  return spreadLabels(specs);
}

function insideLabels(subset: OrganSubset): LabelSpec[] {
  const { model } = subset;
  const specs: LabelSpec[] = [];
  for (const [pattern, text, side] of INSIDE_LABELS) {
    const i = subset.pieces.find((piece) => pattern.test(model.names[model.name[piece]]));
    if (i == null) continue;
    specs.push({
      key: `${subset.groupOf[i]}:${text}`,
      text,
      anchor: [model.center[i * 3], model.center[i * 3 + 1], model.center[i * 3 + 2]],
      side,
      lift: 0,
    });
  }
  return spreadLabels(specs);
}

/** Labels follow the left hemisphere when the halves split. */
function withSplit(spec: LabelSpec, split: boolean): LabelSpec {
  if (!split || spec.anchor[0] <= 0) return spec;
  return { ...spec, anchor: [spec.anchor[0] + SPLIT, spec.anchor[1], spec.anchor[2]] };
}
