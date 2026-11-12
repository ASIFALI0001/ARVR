// Anatomy Atlas: the real Z-Anatomy models of six body systems.
// Step through the systems (or stack them), make layers see-through, tap a part
// to name it, show labels, slice the body, pull the organs apart and search.
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { navigate, useRoute } from '../../router/router';
import { ModuleShell } from '../../ui/layout';
import { XRViewer } from '../../xr/XRViewer';
import { isPhoneCamera } from '../../xr/viewModes';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, Chip, IconButton, SegmentedControl, Slider } from '../../ui/controls';
import { toast } from '../../ui/toastStore';
import { IconBack, IconChevronRight, IconExplode, IconHelp, IconLabel, IconLayers, IconPlay, IconReset, IconSearch, IconSlice, IconTarget } from '../../ui/icons';
import { entryFor, forgetFailedParts, getParts, requestSystem, tissueOfName, useAtlasModels, type PartsFile } from './atlasModel';
import { AtlasScene, type AtlasFocus, type AtlasSelection, type AtlasSlice, type SliceAxis } from './AtlasScene';
import { ANATOMY_BACKGROUND } from './sceneUtils';
import { searchAtlas, type SearchResult } from './search';
import { isSystemId, SYSTEM_IDS, SYSTEMS, systemDef, tissueDef, type SystemId } from './systems';
import type { ArOptions } from '../../xr/ar/arTypes';

/** AR: the body at life size (its feet on the floor, organs at their real height) or 30 cm tall on a table. */
const ATLAS_AR: ArOptions = {
  sizes: [
    { id: 'life', label: 'Life size', scale: () => 1, rest: 'origin' },
    { id: 'table', label: 'Tabletop', scale: () => 0.3 / 1.75, rest: 'origin' },
  ],
};

type Mode = 'single' | 'overlay';
type Panel = 'none' | 'layers' | 'search' | 'help';
type Tool = 'none' | 'explode' | 'slice';
type Flags = Record<SystemId, boolean>;
type Levels = Record<SystemId, number>;


const ALL_SOLID = Object.fromEntries(SYSTEM_IDS.map((id) => [id, 1])) as Levels;
const only = (id: SystemId): Flags => Object.fromEntries(SYSTEM_IDS.map((s) => [s, s === id])) as Flags;

const XRAY_SYSTEMS: SystemId[] = ['skeleton', 'muscles', 'nerves', 'vessels', 'organs'];
const XRAY_OPACITY: Levels = { ...ALL_SOLID, muscles: 0.18, skeleton: 0.4 };

/** Start state from the URL, e.g. #/anatomy/atlas?sys=skeleton,organs or ?preset=xray */
function initialState(query: URLSearchParams) {
  const xray = query.get('preset') === 'xray';
  const requested = (query.get('sys') ?? '').split(',').filter(isSystemId);
  const list: SystemId[] = xray ? XRAY_SYSTEMS : requested.length ? requested : ['skeleton'];
  const visible = Object.fromEntries(SYSTEM_IDS.map((id) => [id, list.includes(id)])) as Flags;
  return {
    mode: (list.length > 1 ? 'overlay' : 'single') as Mode,
    current: xray ? ('organs' as SystemId) : list[0],
    visible,
    opacity: xray ? XRAY_OPACITY : ALL_SOLID,
  };
}

const SLICE_AXES: Array<{ value: SliceAxis; label: string }> = [
  { value: 'y', label: 'Top' },
  { value: 'z', label: 'Front' },
  { value: 'x', label: 'Side' },
];

export default function AnatomyAtlas() {
  const parts = use(getParts());
  const { query } = useRoute();
  // In AR, Magic Window and VR the phone is the camera: the buttons that move the 3D camera are hidden.
  const arMode = isPhoneCamera(query.get('mode'));
  const [initial] = useState(() => initialState(query));
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [current, setCurrent] = useState<SystemId>(initial.current);
  const [visible, setVisible] = useState<Flags>(initial.visible);
  const [opacity, setOpacity] = useState<Levels>(initial.opacity);
  const [labels, setLabels] = useState(false);
  const [tool, setTool] = useState<Tool>('none');
  const [explode, setExplode] = useState(0);
  const [slice, setSlice] = useState<AtlasSlice>({ axis: 'z', at: 0.5 });
  const [selection, setSelection] = useState<AtlasSelection | null>(null);
  const [focus, setFocus] = useState<AtlasFocus | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [panel, setPanel] = useState<Panel>('none');
  const { status, models } = useAtlasModels();

  // Systems on screen (the attachments bring the skeleton they sit on).
  const shown = SYSTEM_IDS.filter((id) => visible[id] || SYSTEMS.some((s) => visible[s.id] && s.requires === id));
  const shownKey = shown.join(',');

  // Download each system the first time it is shown.
  useEffect(() => {
    if (!parts) return;
    shownKey.split(',').filter(isSystemId).forEach(requestSystem);
  }, [parts, shownKey]);
  useEffect(() => () => forgetFailedParts(), []);

  const failed = !parts || (shown.length > 0 && shown.every((id) => status[id] === 'error'));
  const loading = shown.some((id) => status[id] === 'loading');
  const activeSelection = selection && shown.includes(selection.system) ? selection : null;
  const currentDef = systemDef(current);
  const step = SYSTEM_IDS.indexOf(current);

  // Tell the user once if one model (of several) could not be downloaded.
  const reported = useRef(new Set<SystemId>());
  useEffect(() => {
    for (const id of SYSTEM_IDS) {
      if (status[id] === 'error' && !reported.current.has(id)) {
        reported.current.add(id);
        toast(`Couldn't load the ${systemDef(id).name.toLowerCase()} model.`, { tone: 'warn' });
      }
    }
  }, [status]);

  // ---------------------------------------------------------------- actions

  // A selection in a system that gets hidden is dropped (so it does not pop up again later).
  const dropSelectionIn = (keep: (system: SystemId) => boolean) => setSelection((s) => (s && !keep(s.system) ? null : s));

  const showOnly = (id: SystemId) => {
    setVisible(only(id));
    setCurrent(id);
    dropSelectionIn((system) => system === id || systemDef(id).requires === system);
  };

  const goTo = (id: SystemId) => {
    if (mode === 'single') showOnly(id);
    else {
      setCurrent(id);
      setVisible((v) => ({ ...v, [id]: true }));
    }
  };

  const onChip = (id: SystemId) => {
    if (mode === 'single') {
      showOnly(id);
      return;
    }
    if (visible[id]) {
      const next = { ...visible, [id]: false };
      setVisible(next);
      if (current === id) setCurrent(SYSTEM_IDS.find((s) => next[s]) ?? id);
      dropSelectionIn((system) => system !== id);
    } else {
      setVisible({ ...visible, [id]: true });
      setCurrent(id);
    }
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    if (next === 'single') showOnly(current);
  };

  const pick = (next: AtlasSelection) => {
    setSelection(next);
    setPanel('none');
  };

  const flyTo = (target: AtlasSelection) => setFocus((f) => ({ ...target, token: (f?.token ?? 0) + 1 }));

  const openTool = (next: Tool) => {
    if (tool === next) {
      setTool('none');
      return;
    }
    if (next === 'explode' && !shown.includes('organs')) goTo('organs');
    setTool(next);
  };

  const pickSearchResult = (result: SearchResult) => {
    const { system } = result;
    if (mode === 'single') showOnly(system);
    else {
      setVisible((v) => ({ ...v, [system]: true }));
      setCurrent(system);
      // Make solid outer layers see-through so the part is not hidden inside them.
      const depth = systemDef(system).depth;
      const outer = shown.filter((id) => systemDef(id).depth > depth && opacity[id] > 0.5);
      if (outer.length) {
        setOpacity((o) => ({ ...o, ...Object.fromEntries(outer.map((id) => [id, 0.25])) }));
        toast('Outer layers are now see-through', { durationMs: 2500 });
      }
    }
    const target: AtlasSelection = { system, name: result.name, scope: result.scope };
    pick(target);
    flyTo(target);
  };

  const xrayPreset = () => {
    setMode('overlay');
    setVisible(Object.fromEntries(SYSTEM_IDS.map((id) => [id, XRAY_SYSTEMS.includes(id)])) as Flags);
    setOpacity(XRAY_OPACITY);
    setCurrent('organs');
    setPanel('none');
  };

  const resetLayers = () => {
    setMode('single');
    showOnly('skeleton');
    setOpacity(ALL_SOLID);
    setExplode(0);
    setTool('none');
  };

  const retry = () => {
    if (!parts) window.location.reload();
    else shown.filter((id) => status[id] === 'error').forEach(requestSystem);
  };

  const info = activeSelection && parts ? describe(parts, activeSelection) : null;
  const showBar = !info && panel === 'none' && !failed;

  return (
    <ModuleShell title="Anatomy Atlas" subtitle={mode === 'single' ? currentDef.name : `${shown.length} systems`} backTo="/anatomy" topic="anatomy">
      <XRViewer
        camera={{ position: [0, 0.9, 3.4], fov: 38, near: 0.02, far: 40 }}
        gl={{ alpha: true, localClippingEnabled: true }}
        background={ANATOMY_BACKGROUND}
        onPointerMissed={() => setSelection(null)}
        ar={ATLAS_AR}
        marker={{ card: 'body' }}
      >
        <AtlasScene
          models={models}
          shown={shown}
          opacity={opacity}
          explode={explode}
          slice={tool === 'slice' ? slice : null}
          selection={activeSelection}
          labelSystem={labels && shown.includes(current) ? current : null}
          onPick={pick}
          focus={focus}
          resetToken={resetToken}
        />
      </XRViewer>

      <div className="hud-top">
        {loading && !failed && (
          <div className="hint glass">
            <span className="spinner spinner--sm" style={{ display: 'inline-block', verticalAlign: '-2px', marginRight: 10 }} />
            Loading {SYSTEMS.filter((s) => status[s.id] === 'loading').map((s) => s.chip.toLowerCase()).join(', ')}
          </div>
        )}
        {!loading && showBar && <div className="hint glass hint--temp atlas-hint">Tap any part to see its name</div>}
      </div>

      {failed && (
        <div className="overlay" role="alert">
          <div className="overlay__card">
            <h2>Couldn&apos;t load the 3D models</h2>
            <p>Check the internet connection and try again. After the first visit they stay on this phone.</p>
            <Button variant="primary" size="lg" onClick={retry}>
              Try again
            </Button>
            <Button onClick={() => navigate('/anatomy', { direction: 'back' })}>Back</Button>
          </div>
        </div>
      )}

      {showBar && (
        <div className="hud-bottom atlas-bottom">
          {tool === 'explode' && (
            <div className="atlas-card glass">
              <div className="atlas-card__grow">
                <Slider label="Pull the organs apart" value={Math.round(explode * 100)} min={0} max={100} onChange={(v) => setExplode(v / 100)} format={(v) => `${v}%`} />
              </div>
              <Button className="btn--ghost" onClick={() => setTool('none')}>
                Done
              </Button>
            </div>
          )}
          {tool === 'slice' && (
            <div className="atlas-card glass">
              <div className="atlas-card__grow">
                <SegmentedControl label="Cut direction" value={slice.axis} options={SLICE_AXES} onChange={(axis) => setSlice((s) => ({ ...s, axis }))} />
                <Slider
                  label="Cut position"
                  value={Math.round(slice.at * 100)}
                  min={2}
                  max={100}
                  onChange={(v) => setSlice((s) => ({ ...s, at: v / 100 }))}
                  format={(v) => (v >= 100 ? 'Whole body' : `${v}%`)}
                />
              </div>
              <Button className="btn--ghost" onClick={() => setTool('none')}>
                Done
              </Button>
            </div>
          )}
          {tool === 'none' && (
            <div className="atlas-card glass atlas-stepper">
              <IconButton label="Previous system" onClick={() => goTo(SYSTEM_IDS[(step + SYSTEM_IDS.length - 1) % SYSTEM_IDS.length])}>
                <IconBack />
              </IconButton>
              <button type="button" className="atlas-stepper__text atlas-stepper__button" onClick={() => setPanel('layers')}>
                <span className="atlas-stepper__title">
                  <span className="atlas-dot" style={{ background: currentDef.color }} />
                  {currentDef.name}
                  <span className="atlas-stepper__count">
                    {step + 1}/{SYSTEM_IDS.length}
                  </span>
                </span>
                <span className="atlas-stepper__desc">{currentDef.description}</span>
              </button>
              <IconButton label="Next system" onClick={() => goTo(SYSTEM_IDS[(step + 1) % SYSTEM_IDS.length])}>
                <IconChevronRight />
              </IconButton>
            </div>
          )}
          <div className="dock">
            <IconButton label="Layers and see-through" onClick={() => setPanel('layers')}>
              <IconLayers />
            </IconButton>
            <IconButton label={labels ? 'Hide labels' : 'Show labels'} on={labels} onClick={() => setLabels(!labels)}>
              <IconLabel />
            </IconButton>
            <IconButton label="Slice the body" on={tool === 'slice'} onClick={() => openTool('slice')}>
              <IconSlice />
            </IconButton>
            <IconButton label="Explode the organs" on={tool === 'explode'} onClick={() => openTool('explode')}>
              <IconExplode />
            </IconButton>
            <IconButton label="Search the body" onClick={() => setPanel('search')}>
              <IconSearch />
            </IconButton>
            {!arMode && (
              <IconButton label="Reset view" onClick={() => setResetToken((n) => n + 1)}>
                <IconReset />
              </IconButton>
            )}
          </div>
        </div>
      )}

      {info && activeSelection && (
        <BottomSheet
          key={`${activeSelection.system}:${activeSelection.name}`}
          title={info.title}
          subtitle={info.subtitle}
          vr={info.text}
          onClose={() => setSelection(null)}
          footer={
            arMode && !info.animation ? undefined : (
              <div className="btn-row">
                {!arMode && (
                  <Button variant="primary" icon={<IconTarget />} onClick={() => flyTo(activeSelection)}>
                    Zoom to it
                  </Button>
                )}
                {info.animation ? (
                  <Button icon={<IconPlay />} onClick={() => navigate(`/anatomy/${info.animation?.view}`)}>
                    {info.animation.title}
                  </Button>
                ) : (
                  !arMode && (
                    <Button icon={<IconReset />} onClick={() => setResetToken((n) => n + 1)}>
                      Reset view
                    </Button>
                  )
                )}
              </div>
            )
          }
        >
          <p>{info.text}</p>
          {info.facts.length > 0 && (
            <div className="sheet__section">
              <div className="sheet__label">Did you know?</div>
              <ul className="facts">
                {info.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
          )}
        </BottomSheet>
      )}

      {panel === 'layers' && !info && (
        <BottomSheet title="Body systems" subtitle="Show them one at a time or stacked" initialSnap="full" onClose={() => setPanel('none')}>
          <div className="sheet__section">
            <SegmentedControl
              label="How systems are shown"
              value={mode}
              options={[
                { value: 'single', label: 'One at a time' },
                { value: 'overlay', label: 'Stacked' },
              ]}
              onChange={changeMode}
            />
          </div>
          {SYSTEMS.map((s) => (
            <div key={s.id} className="sheet__section atlas-layer">
              <Chip selected={visible[s.id]} color={s.color} loading={status[s.id] === 'loading'} onClick={() => onChip(s.id)}>
                {s.name}
              </Chip>
              {shown.includes(s.id) && (
                <Slider
                  label="Opacity"
                  value={Math.round(opacity[s.id] * 100)}
                  min={10}
                  max={100}
                  step={5}
                  onChange={(v) => setOpacity((o) => ({ ...o, [s.id]: v / 100 }))}
                  format={(v) => (v >= 100 ? 'Solid' : `${v}%`)}
                />
              )}
            </div>
          ))}
          <div className="sheet__section btn-row">
            <Button variant="primary" onClick={xrayPreset}>
              X-ray: everything
            </Button>
            <Button onClick={resetLayers}>Reset</Button>
          </div>
          <div className="sheet__section">
            <Button className="btn--ghost" icon={<IconHelp />} onClick={() => setPanel('help')}>
              How to explore
            </Button>
          </div>
        </BottomSheet>
      )}

      {panel === 'search' && !info && parts && <SearchSheet parts={parts} onPick={pickSearchResult} onClose={() => setPanel('none')} />}

      {panel === 'help' && !info && (
        <BottomSheet title="How to explore" onClose={() => setPanel('none')}>
          <ul className="facts">
            <li>Tap any part of the body to see its name and what it does. Tap empty space to let go.</li>
            <li>Drag with one finger to turn the body. Pinch to zoom. Drag with two fingers to move.</li>
            <li>The arrows at the bottom step through the six body systems. Tap the system name to stack them.</li>
            <li>Slice cuts through the body, like a scan. Explode pulls the organs apart.</li>
            <li>Search finds any of about 2,500 named parts.</li>
          </ul>
          <p className="field__hint">3D models: Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D.</p>
        </BottomSheet>
      )}
    </ModuleShell>
  );
}

function describe(parts: PartsFile, selection: AtlasSelection) {
  const tissue = tissueOfName(parts, selection.system, selection.name);
  const entry = entryFor(selection.system, selection.name, tissue);
  const tissueInfo = tissueDef(tissue);
  const system = systemDef(selection.system).name;
  const showEntry = entry && selection.scope === 'entry';
  let subtitle = system;
  if (showEntry) {
    if (entry.title !== selection.name) subtitle = `${selection.name} · ${system}`;
  } else {
    const kind = entry?.title ?? tissueInfo.label;
    if (kind !== selection.name) subtitle = `${kind} · ${system}`;
  }
  return {
    title: showEntry ? entry.title : selection.name,
    subtitle,
    text: entry?.text ?? tissueInfo.info,
    facts: entry?.facts ?? [],
    animation: entry?.animation,
  };
}

function SearchSheet({ parts, onPick, onClose }: { parts: PartsFile; onPick: (result: SearchResult) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const results = useMemo(() => searchAtlas(parts, text), [parts, text]);
  return (
    <BottomSheet title="Search the body" initialSnap="full" onClose={onClose}>
      <input
        className="search-input"
        type="search"
        placeholder="Try heart, femur, liver…"
        aria-label="Search for a body part"
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="search"
        autoComplete="off"
        autoFocus
      />
      {text.trim().length >= 2 && results.length === 0 && <p className="field__hint">Nothing found. Try another word.</p>}
      <ul className="search-results">
        {results.map((result) => (
          <li key={result.key}>
            <button type="button" className="search-result" onClick={() => onPick(result)}>
              <span className="search-result__title">{result.title}</span>
              <span className="search-result__meta">
                <span className="atlas-dot" style={{ background: systemDef(result.system).color }} />
                {result.scope === 'entry' ? `Key structure · ${result.subtitle}` : result.subtitle}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </BottomSheet>
  );
}
