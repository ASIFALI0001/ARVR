import { useState } from 'react';
import { setQuery, useRoute } from '../../router/router';
import { ModuleShell } from '../../ui/layout';
import { SegmentedControl } from '../../ui/controls';
import { XRViewer } from '../../xr/XRViewer';
import { CameraPose } from '../../three/CameraPose';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { DEFAULT_LAYERS, type BodyLayers, type OrganDef, type OrganSystemId } from './bodyData';
import WholeBody, { WholeBodySheet } from './WholeBody';
import OrganSystems, { OrganSystemsSheet } from './OrganSystems';
import BeatingHeart, { DEFAULT_BPM, HeartSheet } from './BeatingHeart';
import Lungs, { LungsSheet, type LungView } from './Lungs';
import Brain, { BrainSheet, type BrainView } from './Brain';
import Digestion, { DigestionSheet } from './Digestion';
import CrossSection, { CrossSectionSheet, type SliceAxis } from './CrossSection';
import ScaleZoom, { ScaleZoomSheet } from './ScaleZoom';

type SubView = 'wholebody' | 'systems' | 'heart' | 'lungs' | 'brain' | 'digestion' | 'crosssection' | 'scalezoom';

const SUB_VIEWS: { value: SubView; label: string }[] = [
  { value: 'wholebody', label: '🧍 Whole body' },
  { value: 'systems', label: '🫀 Systems' },
  { value: 'heart', label: '❤️ Heart' },
  { value: 'lungs', label: '🫁 Lungs' },
  { value: 'brain', label: '🧠 Brain' },
  { value: 'digestion', label: '🍽️ Digestion' },
  { value: 'crosssection', label: '🔬 Cross-section' },
  { value: 'scalezoom', label: '🔍 Scale zoom' },
];

function parseSubView(value: string | null): SubView {
  return SUB_VIEWS.some((v) => v.value === value) ? (value as SubView) : 'wholebody';
}

export default function HumanBody() {
  const { query } = useRoute();
  const subView = parseSubView(query.get('view'));
  // Portrait phones have less free space between the tabs and the panel: start further back.
  const portrait = useMediaQuery('(orientation: portrait)');
  const cameraZ = portrait ? 16 : 12;

  // Whole body
  const [layers, setLayers] = useState<BodyLayers>(DEFAULT_LAYERS);
  const [selectedOrgan, setSelectedOrgan] = useState<OrganDef | null>(null);
  // Organ systems
  const [selectedSystem, setSelectedSystem] = useState<OrganSystemId | null>('circulatory');
  // Heart
  const [heartBpm, setHeartBpm] = useState(DEFAULT_BPM);
  const [exercise, setExercise] = useState(false);
  const [selectedHeartPart, setSelectedHeartPart] = useState<string | null>(null);
  // Lungs
  const [breathingRate, setBreathingRate] = useState(14);
  const [lungView, setLungView] = useState<LungView>('lungs');
  // Brain
  const [brainView, setBrainView] = useState<BrainView>('brain');
  const [selectedLobe, setSelectedLobe] = useState<string | null>(null);
  // Digestion
  const [digestionStage, setDigestionStage] = useState(0);
  const [digestionPlay, setDigestionPlay] = useState(false);
  // Cross-section
  const [sliceY, setSliceY] = useState(0.5);
  const [axis, setAxis] = useState<SliceAxis>('y');
  // Scale zoom
  const [scaleLevel, setScaleLevel] = useState(0);

  // Exercise bumps the heart rate (and a fast rate counts as exercise).
  const changeExercise = (on: boolean) => {
    setExercise(on);
    setHeartBpm(on ? 140 : DEFAULT_BPM);
  };
  const changeBpm = (bpm: number) => {
    setHeartBpm(bpm);
    setExercise(bpm > 100);
  };

  const clearSelection = () => {
    if (subView === 'wholebody') setSelectedOrgan(null);
    if (subView === 'heart') setSelectedHeartPart(null);
    if (subView === 'brain') setSelectedLobe(null);
  };

  return (
    <ModuleShell title="Human Body Explorer" subtitle={SUB_VIEWS.find((v) => v.value === subView)?.label.replace(/^\S+\s/, '')} backTo="/anatomy" topic="anatomy">
      <XRViewer camera={{ position: [0, 1, 12], fov: 50, near: 0.001, far: 5000 }} gl={{ localClippingEnabled: true }} onPointerMissed={clearSelection}>
        <CameraPose key={`${subView}-${cameraZ}`} position={[0, 1, cameraZ]} target={[0, 1, 0]} />
        {subView === 'wholebody' && <WholeBody layers={layers} selectedOrgan={selectedOrgan} onSelectOrgan={setSelectedOrgan} />}
        {subView === 'systems' && <OrganSystems selectedSystem={selectedSystem} />}
        {subView === 'heart' && <BeatingHeart bpm={heartBpm} selectedPart={selectedHeartPart} onSelectPart={setSelectedHeartPart} exercise={exercise} />}
        {subView === 'lungs' && <Lungs breathingRate={breathingRate} view={lungView} />}
        {subView === 'brain' && <Brain view={brainView} selectedLobe={selectedLobe} onSelectLobe={setSelectedLobe} />}
        {subView === 'digestion' && <Digestion stageIndex={digestionStage} setStageIndex={setDigestionStage} autoPlay={digestionPlay} />}
        {subView === 'crosssection' && <CrossSection sliceY={sliceY} axis={axis} />}
        {subView === 'scalezoom' && <ScaleZoom levelIndex={scaleLevel} />}
      </XRViewer>

      <div className="hud-top">
        <SegmentedControl label="Choose a view" scroll value={subView} options={SUB_VIEWS} onChange={(v) => setQuery({ view: v })} />
      </div>

      {subView === 'wholebody' && (
        <WholeBodySheet
          layers={layers}
          onToggleLayer={(key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
          selectedOrgan={selectedOrgan}
          onCloseOrgan={() => setSelectedOrgan(null)}
        />
      )}
      {subView === 'systems' && <OrganSystemsSheet selectedSystem={selectedSystem} onSelect={setSelectedSystem} />}
      {subView === 'heart' && (
        <HeartSheet
          bpm={heartBpm}
          onBpmChange={changeBpm}
          exercise={exercise}
          onExerciseChange={changeExercise}
          selectedPart={selectedHeartPart}
          onClosePart={() => setSelectedHeartPart(null)}
        />
      )}
      {subView === 'lungs' && (
        <LungsSheet view={lungView} onViewChange={setLungView} breathingRate={breathingRate} onBreathingRateChange={setBreathingRate} />
      )}
      {subView === 'brain' && (
        <BrainSheet
          view={brainView}
          onViewChange={(v) => {
            setBrainView(v);
            setSelectedLobe(null);
          }}
          selectedLobe={selectedLobe}
          onSelectLobe={setSelectedLobe}
        />
      )}
      {subView === 'digestion' && (
        <DigestionSheet stageIndex={digestionStage} setStageIndex={setDigestionStage} autoPlay={digestionPlay} setAutoPlay={setDigestionPlay} />
      )}
      {subView === 'crosssection' && <CrossSectionSheet axis={axis} setAxis={setAxis} sliceY={sliceY} setSliceY={setSliceY} />}
      {subView === 'scalezoom' && <ScaleZoomSheet levelIndex={scaleLevel} setLevelIndex={setScaleLevel} />}
    </ModuleShell>
  );
}
