// Digestion: follow a meal through the real digestive tract (Z-Anatomy organs).
// Each step flies the camera to its organs, makes them glow and dims the rest;
// the oesophagus squeezes in a peristaltic wave and the stomach churns.
import { useEffect, useMemo, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Vector3 } from 'three';
import { haptic, isTap } from '../../three/interaction';
import { IconButton } from '../../ui/controls';
import { IconBack, IconChevronRight, IconPause, IconPlay } from '../../ui/icons';
import { pieceAt, type SystemModel } from '../anatomy/atlasModel';
import { CameraRig, Label3D, StudioLights, XrayGhost } from '../anatomy/sceneKit';
import { frameBox, spreadLabels, type CameraFocus, type LabelSpec } from '../anatomy/sceneUtils';
import { InfoSheet, PhysioShell, type PartInfo } from './common';
import { AR_ORGAN, CARD_BODY, CREDITS, isShot, usePhysioModels } from './physio';
import { OrganLook, buildSubset, createSubsetRaycast, rules } from './organKit';

const MOUTH = 0;
const SALIVARY = 1;
const OESOPHAGUS = 2;
const STOMACH = 3;
const LIVER = 4;
const GALLBLADDER = 5;
const PANCREAS = 6;
const SMALL = 7;
const LARGE = 8;

const pickDigestive = rules([
  [/^Tongue$|^Gingiva|^Uvula/, MOUTH],
  [/^(Sublingual|Submandibular|Parotid) gland/, SALIVARY],
  [/^Oesophagus$/, OESOPHAGUS],
  [/^Stomach$/, STOMACH],
  [/segment of liver/, LIVER],
  [/^Gallbladder$/, GALLBLADDER],
  [/^Pancrea/, PANCREAS],
  [/^(Duodenum|Small intestine)$/, SMALL],
  [/colon|appendix|taenia|^Meso/, LARGE],
]);

/** The skeleton as a faint outline for context. */
const pickContext = rules([], (tissue) => (tissue === 'bone' || tissue === 'teeth' ? 0 : null));

const NAMES: Record<number, string> = {
  [MOUTH]: 'Tongue',
  [SALIVARY]: 'Salivary glands',
  [OESOPHAGUS]: 'Oesophagus',
  [STOMACH]: 'Stomach',
  [LIVER]: 'Liver',
  [GALLBLADDER]: 'Gallbladder',
  [PANCREAS]: 'Pancreas',
  [SMALL]: 'Small intestine',
  [LARGE]: 'Large intestine',
};

interface Step {
  title: string;
  time: string;
  text: string;
  groups: number[];
  /** Where the camera looks from (x = the body's left). */
  view: [number, number, number];
}

const STEPS: Step[] = [
  {
    title: 'Mouth',
    time: 'About a minute',
    text: 'Teeth cut and grind the food. Saliva wets it and starts digesting starch, and the tongue rolls it into a soft ball, the bolus.',
    groups: [MOUTH, SALIVARY],
    view: [0.55, 0.15, 1],
  },
  {
    title: 'Oesophagus',
    time: 'About 8 seconds',
    text: 'Rings of muscle squeeze behind the bolus in a wave (peristalsis) and push it down to the stomach, even if you are upside down.',
    groups: [OESOPHAGUS],
    view: [0.3, 0.1, 1],
  },
  {
    title: 'Stomach',
    time: '2 to 4 hours',
    text: 'Strong muscle walls churn the food with acid and enzymes until it becomes a thick liquid called chyme.',
    groups: [STOMACH],
    view: [1, 0.25, 0.75],
  },
  {
    title: 'Small intestine',
    time: '3 to 5 hours',
    text: 'Bile from the liver and gallbladder and juices from the pancreas finish digestion. Tiny villi absorb the nutrients into the blood.',
    groups: [SMALL, LIVER, GALLBLADDER, PANCREAS],
    view: [0.1, 0.15, 1],
  },
  {
    title: 'Large intestine',
    time: '10 hours to 2 days',
    text: 'Water and salts are absorbed and helpful bacteria break down what is left. The rest is stored until it leaves the body.',
    groups: [LARGE],
    view: [0, 0.1, 1],
  },
];

const STEP_OF_GROUP: Record<number, number> = {
  [MOUTH]: 0,
  [SALIVARY]: 0,
  [OESOPHAGUS]: 1,
  [STOMACH]: 2,
  [SMALL]: 3,
  [LIVER]: 3,
  [GALLBLADDER]: 3,
  [PANCREAS]: 3,
  [LARGE]: 4,
};

const ORGAN_INFO: Record<number, PartInfo> = {
  [MOUTH]: { title: 'Tongue', text: 'A bundle of muscles covered in taste buds. It moves food between the teeth and pushes it back to be swallowed.' },
  [SALIVARY]: { title: 'Salivary glands', text: 'They make about a litre of saliva a day. It wets the food and starts digesting starch.' },
  [OESOPHAGUS]: { title: 'Oesophagus', text: 'A muscular tube about 25 cm long from the throat to the stomach. Waves of muscle push the food down.' },
  [STOMACH]: { title: 'Stomach', text: 'A stretchy bag of muscle that churns food with acid and enzymes. A layer of mucus stops it from digesting itself.' },
  [LIVER]: { title: 'Liver', text: 'The largest internal organ. It makes bile, which breaks fat into tiny droplets, and processes the nutrients the blood brings from the gut.' },
  [GALLBLADDER]: { title: 'Gallbladder', text: 'Stores bile from the liver and squeezes it into the small intestine after a fatty meal.' },
  [PANCREAS]: { title: 'Pancreas', text: 'Makes digestive juices for the small intestine, and the hormones insulin and glucagon that control blood sugar.' },
  [SMALL]: { title: 'Small intestine', text: 'About 6 metres of coiled tube where most food is digested and absorbed through millions of tiny villi.' },
  [LARGE]: { title: 'Large intestine', text: 'About 1.5 metres long. It absorbs water and salts; trillions of helpful bacteria live here.' },
};

const AUTO_ADVANCE_S = 9;

export default function DigestionModule() {
  const { models, failed, retry } = usePhysioModels(['organs', 'skeleton']);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [info, setInfo] = useState<PartInfo | null>(null);
  // The camera shows the whole tract until you start the journey.
  const [follow, setFollow] = useState(false);

  // Auto-play moves to the next step every few seconds.
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), AUTO_ADVANCE_S * 1000);
    return () => window.clearTimeout(id);
  }, [playing, step]);

  const go = (next: number) => {
    setStep((next + STEPS.length) % STEPS.length);
    setFollow(true);
    setInfo(null);
  };
  const current = STEPS[step];

  return (
    <PhysioShell
      title="Digestion"
      subtitle={`Step ${step + 1} of ${STEPS.length} · ${current.title}`}
      loading={!models}
      failed={failed}
      onRetry={retry}
      onPointerMissed={() => setInfo(null)}
      ar={AR_ORGAN}
      marker={CARD_BODY}
      scene={
        models && (
          <DigestionScene
            organs={models[0]}
            skeleton={models[1]}
            step={step}
            follow={follow}
            onPickGroup={(group) => {
              setPlaying(false);
              setFollow(true);
              setStep(STEP_OF_GROUP[group] ?? step);
              setInfo({ ...ORGAN_INFO[group], subtitle: `Digestion · step ${(STEP_OF_GROUP[group] ?? 0) + 1}` });
            }}
          />
        )
      }
    >
      {models && !info && (
        <div className="hud-bottom">
          <div className="story glass">
            <div className="story__head">
              <span className="story__title">{current.title}</span>
              <span className="story__meta">{current.time}</span>
            </div>
            <p className="story__text">{current.text}</p>
            <div className="story__controls">
              <IconButton label="Previous step" onClick={() => go(step - 1)}>
                <IconBack />
              </IconButton>
              <div className="story__dots" aria-hidden="true">
                {STEPS.map((s, i) => (
                  <span key={s.title} className={i === step ? 'is-on' : undefined} />
                ))}
              </div>
              <IconButton label={playing ? 'Pause' : 'Play the journey'} on={playing} onClick={() => { setPlaying(!playing); setFollow(true); }}>
                {playing ? <IconPause /> : <IconPlay />}
              </IconButton>
              <IconButton label="Next step" onClick={() => go(step + 1)}>
                <IconChevronRight />
              </IconButton>
            </div>
          </div>
        </div>
      )}
      {info && <InfoSheet info={info} credit={CREDITS.zAnatomy} onClose={() => setInfo(null)} />}
    </PhysioShell>
  );
}

interface SceneProps {
  organs: SystemModel;
  skeleton: SystemModel;
  step: number;
  follow: boolean;
  onPickGroup: (group: number) => void;
}

function DigestionScene({ organs, skeleton, step, follow, onPickGroup }: SceneProps) {
  const [shot] = useState(isShot);
  const subset = useMemo(() => buildSubset(organs, pickDigestive), [organs]);
  const context = useMemo(() => buildSubset(skeleton, pickContext), [skeleton]);
  const look = useMemo(() => new OrganLook({ roughness: 0.5 }), []);
  useEffect(() => () => look.dispose(), [look]);
  useEffect(() => () => subset.geometry.dispose(), [subset]);
  useEffect(() => () => context.geometry.dispose(), [context]);
  const raycast = useMemo(() => createSubsetRaycast(subset, look), [subset, look]);

  // Pivots: each organ's own centre (churning, peristalsis).
  useEffect(() => {
    subset.groups.forEach((g) => g && look.setPivot(g.id, g.center));
  }, [subset, look]);

  const active = STEPS[step].groups;
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const k = 1 - Math.exp(-delta * 6); // ease towards the target state
    for (const g of subset.groups) {
      if (!g) continue;
      const on = active.includes(g.id);
      look.easeGlow(g.id, on ? 0.1 + 0.08 * (0.5 + 0.5 * Math.sin(t * 3)) : 0, k);
      look.easeFade(g.id, on ? 0 : 0.75, k);
      look.setScale(g.id, 1);
    }
    // Stomach churns, intestines mix, oesophagus squeezes in a wave from top to bottom.
    const stomach = subset.groups[STOMACH];
    if (stomach && active.includes(STOMACH)) {
      look.setScale(STOMACH, 1 + 0.03 * Math.sin(t * 2.2), 1 + 0.025 * Math.sin(t * 2.2 + 1.3), 1 + 0.03 * Math.sin(t * 2.2 + 2.1));
    }
    if (active.includes(SMALL)) look.setScale(SMALL, 1 + 0.012 * Math.sin(t * 3.1), 1 + 0.01 * Math.sin(t * 2.7 + 1), 1 + 0.012 * Math.sin(t * 2.9 + 2));
    if (active.includes(LARGE)) look.setScale(LARGE, 1 + 0.01 * Math.sin(t * 1.6), 1, 1 + 0.01 * Math.sin(t * 1.6 + 1.5));
    const tube = subset.groups[OESOPHAGUS];
    if (tube && active.includes(OESOPHAGUS)) {
      const top = tube.box.max.y;
      const bottom = tube.box.min.y;
      const phase = (t % 2.4) / 2.4;
      look.setWave(OESOPHAGUS, top + (bottom - top) * phase, 0.55, 0.018);
    } else look.setWave(-1, 0, 0, 1);
  });

  // Camera: the whole tract first, then the organs of each step.
  const frame = frameBox(subset.bounds.min.toArray() as [number, number, number], subset.bounds.max.toArray() as [number, number, number]);
  const focus = useMemo<CameraFocus>(() => {
    const box = subset.groups[active[0]]?.box.clone();
    for (const g of active) {
      const group = subset.groups[g];
      if (group && box) box.union(group.box);
    }
    const center = box ? box.getCenter(new Vector3()) : subset.bounds.getCenter(new Vector3());
    const radius = box ? box.getSize(new Vector3()).length() / 2 : 0.3;
    return { token: step + 1, center: center.toArray() as [number, number, number], radius: Math.max(0.08, radius * 1.1), direction: STEPS[step].view };
  }, [subset, active, step]);

  const labels = useMemo<LabelSpec[]>(() => {
    const specs = active
      .map((g) => subset.groups[g])
      .filter((g): g is NonNullable<typeof g> => !!g)
      .map((g, i) => ({
        key: String(g.id),
        text: NAMES[g.id],
        anchor: g.center.toArray() as [number, number, number],
        side: (g.center.x > 0.01 ? 1 : g.center.x < -0.01 ? -1 : i % 2 ? -1 : 1) as 1 | -1,
        lift: 0,
      }));
    return spreadLabels(specs);
  }, [subset, active]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event) || event.faceIndex == null) return;
    event.stopPropagation();
    haptic();
    const group = subset.groupOf[pieceAt(organs, event.faceIndex)];
    if (group >= 0) onPickGroup(group);
  };

  return (
    <>
      <StudioLights />
      <XrayGhost geometry={context.geometry} opacity={0.09} />
      <mesh geometry={subset.geometry} material={look.material} raycast={raycast} onClick={handleClick} />
      {!shot && labels.map((spec) => (
        <Label3D key={spec.key} spec={spec} />
      ))}
      <CameraRig frame={frame} focus={follow ? focus : null} margin={1.15} />
    </>
  );
}

