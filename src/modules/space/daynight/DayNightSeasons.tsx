import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { ModuleShell } from '../../../ui/layout';
import { XRViewer } from '../../../xr/XRViewer';
import { CameraPose } from '../../../three/CameraPose';
import { OnlyIn3d, VrViewpoint } from '../../../xr/vr/VrViewpoint';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button, IconButton, Slider, Toggle } from '../../../ui/controls';
import { IconInfo, IconPause, IconPlay, IconSliders } from '../../../ui/icons';
import { Text3D } from '../../../three/Text3D';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';
import { useDisposable } from '../../../three/dispose';

// ------------------------- Astronomy helpers -------------------------

const TILT = 23.44; // Earth's axial tilt in degrees
const TILT_RAD = (TILT * Math.PI) / 180;
const ORBIT_R = 6; // Earth's orbital radius in scene units
const EARTH_R = 1.5; // Earth's visual radius

// Day-of-year → orbital angle (alpha=0 → December solstice, Earth at +X)
function dayToAlpha(day: number): number {
  return (2 * Math.PI * (day - 355)) / 365;
}

// Subsolar latitude (declination of the Sun) for a given orbital angle.
function subsolarLatitude(day: number): number {
  const alpha = dayToAlpha(day);
  // sin(delta) = -sin(tilt) * cos(alpha)
  return (Math.asin(-Math.sin(TILT_RAD) * Math.cos(alpha)) * 180) / Math.PI;
}

// Earth's rotation angle (around its tilted axis) so that the prime meridian
// faces the Sun at noon local time at the given day & hour.
function earthSpinAngle(day: number, hour: number): number {
  const alpha = dayToAlpha(day);
  // Noon: prime meridian (body +X) points toward the Sun direction
  // (-cos(alpha), 0, -sin(alpha)) in world frame.
  // After tilt (around Z by +tilt), body +X is (cos(tilt), sin(tilt), 0) in world.
  // Solving gives: spin_noon = atan2(sin(alpha), cos(alpha) * cos(tilt)).
  const spinNoon = Math.atan2(Math.sin(alpha), Math.cos(alpha) * Math.cos(TILT_RAD));
  return spinNoon + ((hour - 12) * Math.PI) / 12;
}

// Day length (in hours) at latitude phi given subsolar latitude delta.
function dayLengthHours(phiDeg: number, deltaDeg: number): number {
  const phi = (phiDeg * Math.PI) / 180;
  const delta = (deltaDeg * Math.PI) / 180;
  const x = -Math.tan(phi) * Math.tan(delta);
  if (x > 1) return 0; // polar night
  if (x < -1) return 24; // polar day
  return (2 * (Math.acos(x) * 12)) / Math.PI;
}

function seasonName(day: number): string {
  // Northern hemisphere seasons (approximate).
  if (day >= 355 || day < 80) return 'Winter (north)';
  if (day < 172) return 'Spring (north)';
  if (day < 266) return 'Summer (north)';
  return 'Autumn (north)';
}

function monthLabel(dayValue: number): string {
  const day = Math.floor(dayValue);
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  // Rough mapping: each month ~30.44 days, starting Jan 1 = day 0.
  const idx = Math.min(11, Math.floor(day / 30.44));
  const dom = Math.max(1, day - Math.floor(idx * 30.44) + 1);
  return `${months[idx]} ${dom}`;
}

function fmtHour(h: number): string {
  const total = Math.round(h * 60) % (24 * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function latLabel(lat: number): string {
  return lat >= 0 ? `${lat}° N` : `${Math.abs(lat)}° S`;
}

// ------------------------- 3D scene -------------------------

/** Values the scene reads every frame (changing them does not re-render React). */
interface LiveState {
  day: number;
  hour: number;
}

// Sun direction in view space, used to show city lights only on the night side.
const sunDirUniform = { value: new THREE.Vector3(1, 0, 0) };
const EARTH_TEXTURES = { map: textureUrl('earth.webp'), night: textureUrl('earth_nightmap.webp') };
const SUN_TEXTURE = { map: textureUrl('sun.webp') };

function DayNightScene({
  liveRef,
  observerLatitude,
  showCircles,
}: {
  liveRef: RefObject<LiveState>;
  observerLatitude: number;
  showCircles: boolean;
}) {
  const earthGroupRef = useRef<THREE.Group>(null);
  const spinGroupRef = useRef<THREE.Group>(null);
  const textures = useTextureSet(EARTH_TEXTURES, ['map', 'night']);
  const scratch = useRef({ earth: new THREE.Vector3(), dir: new THREE.Vector3() });

  // Earth material: day map + real city lights that only glow on the night side.
  const earthMaterial = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      map: textures.map,
      emissiveMap: textures.night,
      emissive: new THREE.Color('#ffd9a0'),
      emissiveIntensity: 1.1,
      roughness: 0.7,
      metalness: 0,
    });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDirView = sunDirUniform;
      shader.fragmentShader = 'uniform vec3 uSunDirView;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= 1.0 - smoothstep(-0.05, 0.25, dot(normal, uSunDirView));',
      );
    };
    return material;
  }, [textures.map, textures.night]);
  useDisposable(earthMaterial);

  // The Sun-direction arrow (from Earth's centre toward the Sun).
  const arrow = useMemo(
    () => new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), EARTH_R * 2.5, 0xffd966, EARTH_R * 0.6, EARTH_R * 0.4),
    [],
  );
  useDisposable(arrow);

  useFrame(({ camera }) => {
    const { day, hour } = liveRef.current;
    const alpha = dayToAlpha(day);
    const s = scratch.current;
    s.earth.set(Math.cos(alpha) * ORBIT_R, 0, Math.sin(alpha) * ORBIT_R);
    earthGroupRef.current?.position.copy(s.earth);
    if (spinGroupRef.current) spinGroupRef.current.rotation.y = earthSpinAngle(day, hour);
    s.dir.copy(s.earth).negate().normalize(); // Earth → Sun
    arrow.setDirection(s.dir);
    sunDirUniform.value.copy(s.dir).transformDirection(camera.matrixWorldInverse);
  });

  return (
    <group ref={earthGroupRef}>
      {/* Earth with axial tilt + spin */}
      <group rotation={[0, 0, TILT_RAD]}>
        <group ref={spinGroupRef}>
          <mesh material={earthMaterial}>
            <sphereGeometry args={[EARTH_R, 64, 64]} />
          </mesh>
          {/* Observer marker: a red cone at the observer's latitude */}
          <ObserverCone latitude={observerLatitude} />
          {/* Polar circles & equator lines */}
          {showCircles && <LatitudeLines />}
        </group>
      </group>
      {/* Sun-direction arrow (world frame, from Earth's centre toward the Sun) */}
      <primitive object={arrow} />
    </group>
  );
}

// A small red cone placed at the observer's latitude, pointing radially
// outward, that follows Earth's spin.
function ObserverCone({ latitude }: { latitude: number }) {
  const { position, quaternion } = useMemo(() => {
    const phi = (latitude * Math.PI) / 180;
    const pos = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0).multiplyScalar(EARTH_R * 1.18);
    // Make the cone (default +Y) point along the radial direction.
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
    return { position: pos.toArray() as [number, number, number], quaternion: q };
  }, [latitude]);
  return (
    <mesh position={position} quaternion={quaternion}>
      <coneGeometry args={[0.08, 0.25, 12]} />
      <meshStandardMaterial color="#ff4d4d" emissive="#ff4d4d" emissiveIntensity={0.7} />
    </mesh>
  );
}

const LATITUDE_RINGS = [
  { lat: 0, color: '#ffffff', opacity: 0.5, label: 'Equator' },
  { lat: 23.44, color: '#ff9d3a', opacity: 0.55, label: 'Tropic of Cancer' },
  { lat: -23.44, color: '#ff9d3a', opacity: 0.55, label: 'Tropic of Capricorn' },
  { lat: 66.56, color: '#7fd3ff', opacity: 0.55, label: 'Arctic Circle' },
  { lat: -66.56, color: '#7fd3ff', opacity: 0.55, label: 'Antarctic Circle' },
];

// Latitude reference rings: equator, tropics, polar circles.
function LatitudeLines() {
  return (
    <>
      {LATITUDE_RINGS.map((r) => {
        const lat = (r.lat * Math.PI) / 180;
        const radius = Math.cos(lat) * EARTH_R * 1.005;
        const y = Math.sin(lat) * EARTH_R * 1.005;
        return (
          <mesh key={r.label} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radius, 0.012, 8, 96]} />
            <meshBasicMaterial color={r.color} transparent opacity={r.opacity} />
          </mesh>
        );
      })}
    </>
  );
}

// Sun + orbit ring, placed in the world frame (not under Earth's group).
function SunAndOrbit({ liveRef }: { liveRef: RefObject<LiveState> }) {
  const dotRef = useRef<THREE.Mesh>(null);
  const { map: sunTexture } = useTextureSet(SUN_TEXTURE, ['map']);

  const orbitGeometry = useMemo(() => {
    const positions = new Float32Array(128 * 3);
    for (let i = 0; i < 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      positions.set([Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);
  useDisposable(orbitGeometry);

  // Earth's current position marker on the orbit (a small dot).
  useFrame(() => {
    const alpha = dayToAlpha(liveRef.current.day);
    dotRef.current?.position.set(Math.cos(alpha) * ORBIT_R, 0, Math.sin(alpha) * ORBIT_R);
  });

  return (
    <>
      {/* Sun at origin */}
      <mesh>
        <sphereGeometry args={[1.0, 48, 48]} />
        <meshBasicMaterial map={sunTexture} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={3} distance={0} decay={0} color="#fffaf0" />
      <mesh>
        <sphereGeometry args={[1.18, 32, 32]} />
        <meshBasicMaterial color="#FDB813" transparent opacity={0.2} side={THREE.BackSide} depthWrite={false} />
      </mesh>

      {/* Orbit ring */}
      <lineLoop geometry={orbitGeometry}>
        <lineBasicMaterial color="#5b9eff" transparent opacity={0.4} />
      </lineLoop>

      <mesh ref={dotRef}>
        <sphereGeometry args={[0.08, 12, 12]} />
        <meshBasicMaterial color="#5b9eff" />
      </mesh>

      {/* Sun label */}
      <Billboard position={[0, 1.6, 0]}>
        <Text3D fontSize={0.4} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
          Sun
        </Text3D>
      </Billboard>
    </>
  );
}

/** Advances the date and time every frame while "Animate" is on. */
function AutoPlay({ liveRef, enabled }: { liveRef: RefObject<LiveState>; enabled: boolean }) {
  useFrame((_state, delta) => {
    if (!enabled) return;
    // 30 simulated days per second; Earth spins once per simulated day.
    liveRef.current.day = (liveRef.current.day + delta * 30) % 365;
    liveRef.current.hour = (liveRef.current.hour + delta * 30 * 24) % 24;
  });
  return null;
}

// ------------------------- Page -------------------------

const QUICK_LATITUDES = [
  { label: 'Equator', val: 0 },
  { label: 'Tropic', val: 23 },
  { label: 'Arctic', val: 67 },
  { label: 'Pole', val: 90 },
];
const QUICK_DATES = [
  { label: 'Mar 21', val: 80 },
  { label: 'Jun 21', val: 172 },
  { label: 'Sep 23', val: 266 },
  { label: 'Dec 21', val: 355 },
];

export default function DayNightSeasons() {
  const [day, setDay] = useState(172); // June 21, summer solstice
  const [hour, setHour] = useState(12); // noon
  const [observerLatitude, setObserverLatitude] = useState(45);
  const [showCircles, setShowCircles] = useState(true);
  const [autoPlay, setAutoPlay] = useState(false);
  const [panel, setPanel] = useState<'none' | 'controls' | 'info'>('none');
  const liveRef = useRef<LiveState>({ day: 172, hour: 12 });
  // Portrait phones are narrow: start further back so Earth and its orbit fit.
  const portrait = useMediaQuery('(orientation: portrait)');

  // While animating, refresh the on-screen numbers a few times per second
  // (the 3D scene itself reads `liveRef` every frame).
  useEffect(() => {
    if (!autoPlay) return;
    const id = window.setInterval(() => {
      setDay(liveRef.current.day);
      setHour(liveRef.current.hour);
    }, 125);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  const changeDay = (value: number) => {
    liveRef.current.day = value;
    setDay(value);
  };
  const changeHour = (value: number) => {
    liveRef.current.hour = value;
    setHour(value);
  };

  const delta = subsolarLatitude(day);
  const dayLen = dayLengthHours(observerLatitude, delta);
  const isPolarDay = dayLen === 24;
  const isPolarNight = dayLen === 0;
  const sunrise = 12 - dayLen / 2;
  const sunset = 12 + dayLen / 2;
  const inDaylight = isPolarDay || (!isPolarNight && hour >= sunrise && hour <= sunset);
  const dayLengthText = isPolarDay ? '24 h (polar day)' : isPolarNight ? '0 h (polar night)' : `${dayLen.toFixed(1)} h`;

  return (
    <ModuleShell title="Day, Night & Seasons" subtitle={monthLabel(day)} backTo="/space" topic="space">
      <XRViewer camera={{ position: [0, 14, 16], fov: 50, near: 0.01, far: 5000 }}>
        <CameraPose key={portrait ? 'portrait' : 'landscape'} position={portrait ? [0, 20, 24] : [0, 14, 16]} />
        <SunAndOrbit liveRef={liveRef} />
        <DayNightScene liveRef={liveRef} observerLatitude={observerLatitude} showCircles={showCircles} />
        <AutoPlay liveRef={liveRef} enabled={autoPlay} />
        <ambientLight intensity={0.12} />
        {/* Magic Window and VR: near the Earth's orbit, the Sun ahead. */}
        <VrViewpoint position={[0, 2, 13]} />
        <OnlyIn3d>
          <OrbitControls enablePan enableZoom enableRotate minDistance={4} maxDistance={40} target={[0, 0, 0]} makeDefault regress />
        </OnlyIn3d>
      </XRViewer>

      <div className="hud-top">
        <div className="hud-card glass">
          <strong>{seasonName(day)}</strong> · {latLabel(observerLatitude)} · day {dayLengthText} ·{' '}
          <strong>{fmtHour(hour)}</strong> {inDaylight ? 'daylight' : 'night'}
        </div>
      </div>

      {panel === 'none' && (
        <div className="hud-bottom">
          <div className="dock">
            <Button variant={autoPlay ? 'primary' : 'default'} icon={autoPlay ? <IconPause size={18} /> : <IconPlay size={18} />} onClick={() => setAutoPlay(!autoPlay)}>
              {autoPlay ? 'Pause' : 'Animate'}
            </Button>
            <span className="dock__sep" />
            <IconButton label="Controls" onClick={() => setPanel('controls')}>
              <IconSliders />
            </IconButton>
            <IconButton label="What am I seeing?" onClick={() => setPanel('info')}>
              <IconInfo />
            </IconButton>
          </div>
        </div>
      )}

      {panel === 'controls' && (
        <BottomSheet title="Day, night & seasons" subtitle="Change the date, time and place" onClose={() => setPanel('none')}>
          <Slider label="Day of year" value={Math.floor(day)} min={0} max={365} onChange={changeDay} format={monthLabel} ticks={['Jan 1', 'Dec 31']} />
          <div className="btn-row" style={{ margin: '4px 0 10px' }}>
            {QUICK_DATES.map((b) => (
              <Button key={b.label} onClick={() => changeDay(b.val)}>
                {b.label}
              </Button>
            ))}
          </div>
          <Slider label="Time of day" value={hour} min={0} max={24} step={0.25} onChange={changeHour} format={fmtHour} ticks={['00:00', '12:00', '24:00']} />
          <Slider label="Where you stand (latitude)" value={observerLatitude} min={-90} max={90} onChange={setObserverLatitude} format={latLabel} ticks={['90°S', '0°', '90°N']} />
          <div className="btn-row" style={{ margin: '4px 0 10px' }}>
            {QUICK_LATITUDES.map((b) => (
              <Button key={b.label} onClick={() => setObserverLatitude(b.val)}>
                {b.label}
              </Button>
            ))}
          </div>
          <Toggle label="Animate (orbit + spin)" checked={autoPlay} onChange={setAutoPlay} />
          <Toggle label="Equator, tropics and polar circles" checked={showCircles} onChange={setShowCircles} />
        </BottomSheet>
      )}

      {panel === 'info' && (
        <BottomSheet title="What you're seeing" subtitle={monthLabel(day)} onClose={() => setPanel('none')}>
          <ul className="facts">
            <li>Season: {seasonName(day)}</li>
            <li>
              The Sun is directly over {delta >= 0 ? `${delta.toFixed(1)}° N` : `${Math.abs(delta).toFixed(1)}° S`}
              {Math.abs(delta) < 0.5 ? ' (equinox)' : Math.abs(delta) > 23 ? ' (solstice)' : ''}
            </li>
            <li>You are at {latLabel(observerLatitude)} (the red cone)</li>
            <li>Day length here: {dayLengthText}</li>
            {!isPolarDay && !isPolarNight && (
              <li>
                Sunrise {fmtHour(sunrise)} · Sunset {fmtHour(sunset)}
              </li>
            )}
            <li>
              Local time {fmtHour(hour)} ({inDaylight ? 'daylight' : 'night'})
            </li>
          </ul>
          <p style={{ marginTop: 10 }}>
            Earth&apos;s axis always points the same way in space (toward Polaris). As Earth orbits, the north pole tilts toward the Sun in
            summer and away in winter — that&apos;s why we have seasons.
          </p>
        </BottomSheet>
      )}
    </ModuleShell>
  );
}
