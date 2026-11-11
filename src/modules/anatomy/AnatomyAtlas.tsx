// Anatomy Atlas: the real Z-Anatomy models of six body systems.
// Toggle systems (one at a time or stacked), make layers see-through, tap a part
// to name it, show labels, pull the organs apart and search for any part.
import { use, useEffect, useMemo, useRef, useState } from 'react';
import { useRoute, navigate } from '../../router/router';
import { ModuleShell } from '../../ui/layout';
import { XRViewer } from '../../xr/XRViewer';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button, Chip, IconButton, SegmentedControl, Slider } from '../../ui/controls';
import { toast } from '../../ui/toastStore';
import {
  IconBack,
  IconChevronRight,
  IconExplode,
  IconHelp,
  IconLabel,
  IconLayers,
  IconPlay,
  IconReset,
  IconSearch,
  IconTarget,
} from '../../ui/icons';
import { entryFor, forgetFailedParts, getParts, requestSystem, tissueOfName, useAtlasModels, type PartsFile } from './atlasModel';
import { AtlasScene, type AtlasFocus, type AtlasSelection } from './AtlasScene';
import { searchAtlas, type SearchResult } from './search';
import { isSystemId, SYSTEM_IDS, SYSTEMS, systemDef, tissueDef, type SystemId } from './systems';

type Mode = 'single' | 'overlay';
type Panel = 'none' | 'layers' | 'search' | 'help';
type Flags = Record<SystemId, boolean>;
type Levels = Record<SystemId, number>;

const BACKGROUND = 'radial-gradient(ellipse at 50% 38%, #1d2a3d 0%, #0b111c 55%, #05080e 100%)';
const ALL_SOLID = Object.fromEntries(SYSTEM_IDS.map((id) => [id, 1])) as Levels;
const only = (id: SystemId): Flags => Object.fromEntries(SYSTEM_IDS.map((s) => [s, s === id])) as Flags;

/** Start state from the URL, e.g. #/anatomy/atlas?sys=skeleton,organs */
function initialState(query: URLSearchParams) {
  const requested = (query.get('sys') ?? '').split(',').filter(isSystemId);
  const list: SystemId[] = requested.length ? requested : ['skeleton'];
  const visible = Object.fromEntries(SYSTEM_IDS.map((id) => [id, list.includes(id)])) as Flags;
  return { mode: (list.length > 1 ? 'overlay' : 'single') as Mode, current: list[0], visible };
}

export default function AnatomyAtlas() {
  const parts = use(getParts());
  const { query } = useRoute();
  const [initial] = useState(() => initialState(query));
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [current, setCurrent] = useState<SystemId>(initial.current);
  const [visible, setVisible] = useState<Flags>(initial.visible);
  const [opacity, setOpacity] = useState<Levels>(ALL_SOLID);
  const [labels, setLabels] = useState(false);
  const [explodeOpen, setExplodeOpen] = useState(false);
  const [explode, setExplode] = useState(0);
  const [selection, setSelection] = useState<AtlasSelection | null>(null);
  const [focus, setFocus] = useState<AtlasFocus | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [panel, setPanel] = useState<Panel>('none');
  const [hasPicked, setHasPicked] = useState(false);
  const { status, models } = useAtlasModels();

  // Systems on screen (the attachments bring the skeleton they sit on).
  const shown = SYSTEM_IDS.filter((id) => visible[id] || SYSTEMS.some((s) => visible[s.id] && s.requires === id));
  const shownKey = shown.join(',');

  // Download each system the first time it is shown.
  useEffect(() => {
    if (!parts) return;
    shownKey.split(',').filter(isSystemId).forEach(requestSystem);
  }, [parts, shownKey]);

  // Tell the user once if a model could not be downloaded.
  const reported = useRef(new Set<SystemId>());
  useEffect(() => {
    for (const id of SYSTEM_IDS) {
      if (status[id] === 'error' && !reported.current.has(id)) {
        reported.current.add(id);
        toast(`Couldn't load the ${systemDef(id).name.toLowerCase()} model. Check the internet connection.`, { tone: 'warn' });
      }
    }
  }, [status]);
  useEffect(() => {
    if (!parts) toast('Could not load the 3D anatomy models (no internet?): showing a simple body.', { tone: 'warn', durationMs: 5000 });
  }, [parts]);
  useEffect(() => () => forgetFailedParts(), []);

  const fallback = !parts || (shown.length > 0 && shown.every((id) => status[id] === 'error'));
  const activeSelection = selection && shown.includes(selection.system) ? selection : null;
  const currentDef = systemDef(current);
  const step = SYSTEM_IDS.indexOf(current);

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
    setHasPicked(true);
  };

  const flyTo = (target: AtlasSelection) => setFocus((f) => ({ ...target, token: (f?.token ?? 0) + 1 }));

  const toggleExplode = () => {
    if (explodeOpen) {
      setExplodeOpen(false);
      return;
    }
    if (!shown.includes('organs')) goTo('organs');
    setExplodeOpen(true);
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
    setVisible({ skeleton: true, muscles: true, nerves: true, vessels: true, organs: true, insertions: false });
    setOpacity({ ...ALL_SOLID, muscles: 0.18, skeleton: 0.4 });
    setCurrent('organs');
    setPanel('none');
  };

  const resetLayers = () => {
    setMode('single');
    showOnly('skeleton');
    setOpacity(ALL_SOLID);
    setExplode(0);
  };

  const info = activeSelection && parts ? describe(parts, activeSelection) : null;
  const showBar = !info && panel === 'none';

  return (
    <ModuleShell
      title="Anatomy Atlas"
      subtitle={mode === 'single' ? currentDef.name : `${shown.length} systems`}
      backTo="/anatomy"
      topic="anatomy"
    >
      <XRViewer
        camera={{ position: [0, 0.9, 3.4], fov: 38, near: 0.02, far: 40 }}
        gl={{ alpha: true }}
        background={BACKGROUND}
        onPointerMissed={() => setSelection(null)}
      >
        <AtlasScene
          models={models}
          shown={shown}
          opacity={opacity}
          explode={explode}
          selection={activeSelection}
          labelSystem={labels && shown.includes(current) ? current : null}
          onPick={pick}
          focus={focus}
          resetToken={resetToken}
          fallback={fallback}
        />
      </XRViewer>

      <div className="hud-top">
        <div className="atlas-chips" role="toolbar" aria-label="Body systems">
          {SYSTEMS.map((s) => (
            <Chip
              key={s.id}
              selected={visible[s.id]}
              color={s.color}
              loading={status[s.id] === 'loading'}
              onClick={() => onChip(s.id)}
            >
              {s.chip}
            </Chip>
          ))}
        </div>
        {!hasPicked && showBar && !fallback && <div className="hint glass atlas-hint">Tap any part to see its name</div>}
      </div>

      {showBar && (
        <div className="hud-bottom atlas-bottom">
          {explodeOpen ? (
            <div className="atlas-card glass">
              <div className="atlas-card__grow">
                <Slider
                  label="Pull the organs apart"
                  value={Math.round(explode * 100)}
                  min={0}
                  max={100}
                  onChange={(v) => setExplode(v / 100)}
                  format={(v) => `${v}%`}
                />
              </div>
              <Button onClick={() => setExplodeOpen(false)}>Done</Button>
            </div>
          ) : (
            <div className="atlas-card glass atlas-stepper">
              <IconButton label="Previous system" className="btn--ghost" onClick={() => goTo(SYSTEM_IDS[(step + SYSTEM_IDS.length - 1) % SYSTEM_IDS.length])}>
                <IconBack />
              </IconButton>
              <div className="atlas-stepper__text">
                <div className="atlas-stepper__title">
                  <span className="atlas-dot" style={{ background: currentDef.color }} />
                  {currentDef.name}
                  <span className="atlas-stepper__count">
                    {step + 1}/{SYSTEM_IDS.length}
                  </span>
                </div>
                <p className="atlas-stepper__desc">{currentDef.description}</p>
              </div>
              <IconButton label="Next system" className="btn--ghost" onClick={() => goTo(SYSTEM_IDS[(step + 1) % SYSTEM_IDS.length])}>
                <IconChevronRight />
              </IconButton>
            </div>
          )}
          <div className="atlas-tools">
            <IconButton label="Layers and see-through" onClick={() => setPanel('layers')}>
              <IconLayers />
            </IconButton>
            <IconButton label={labels ? 'Hide labels' : 'Show labels'} on={labels} onClick={() => setLabels(!labels)}>
              <IconLabel />
            </IconButton>
            <IconButton label="Explode the organs" on={explodeOpen} onClick={toggleExplode}>
              <IconExplode />
            </IconButton>
            <IconButton label="Search the body" onClick={() => setPanel('search')}>
              <IconSearch />
            </IconButton>
            <IconButton label="Reset view" onClick={() => setResetToken((n) => n + 1)}>
              <IconReset />
            </IconButton>
            <IconButton label="How to explore" onClick={() => setPanel('help')}>
              <IconHelp />
            </IconButton>
          </div>
        </div>
      )}

      {info && activeSelection && (
        <BottomSheet
          key={`${activeSelection.system}:${activeSelection.name}`}
          title={info.title}
          subtitle={info.subtitle}
          onClose={() => setSelection(null)}
          footer={
            <div className="btn-row">
              <Button variant="primary" icon={<IconTarget />} onClick={() => flyTo(activeSelection)}>
                Zoom to it
              </Button>
              {info.animation ? (
                <Button icon={<IconPlay />} onClick={() => navigate(`/anatomy/body?view=${info.animation?.view}`)}>
                  {info.animation.title}
                </Button>
              ) : (
                <Button icon={<IconReset />} onClick={() => setResetToken((n) => n + 1)}>
                  Reset view
                </Button>
              )}
            </div>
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
        <BottomSheet title="Layers" subtitle="Show systems and make them see-through" initialSnap="full" onClose={() => setPanel('none')}>
          <div className="sheet__section">
            <SegmentedControl
              label="How systems are shown"
              value={mode}
              options={[
                { value: 'single', label: 'One at a time' },
                { value: 'overlay', label: 'Overlay' },
              ]}
              onChange={changeMode}
            />
            <p className="field__hint" style={{ marginTop: 6 }}>
              {mode === 'single' ? 'Tap a system to see it on its own.' : 'Stack systems on top of each other, like the layers of the body.'}
            </p>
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
            <Button onClick={resetLayers}>Reset layers</Button>
          </div>
        </BottomSheet>
      )}

      {panel === 'search' && !info && parts && <SearchSheet parts={parts} onPick={pickSearchResult} onClose={() => setPanel('none')} />}

      {panel === 'help' && !info && (
        <BottomSheet title="How to explore" onClose={() => setPanel('none')}>
          <ul className="facts">
            <li>Tap any part of the body to see its name and what it does. Tap empty space to let go.</li>
            <li>Drag with one finger to turn the body. Pinch to zoom. Drag with two fingers to move.</li>
            <li>Use the coloured buttons at the top to switch body systems, or the arrows at the bottom to step through them.</li>
            <li>Layers: stack systems in Overlay mode and make the outer ones see-through.</li>
            <li>Labels name the key parts of the system shown in the bottom card.</li>
            <li>Explode pulls the organs apart. Search finds any of about 2,500 named parts.</li>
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
