import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { ModuleShell } from '../../../ui/layout';
import { XRViewer } from '../../../xr/XRViewer';
import { CameraPose } from '../../../three/CameraPose';
import { OnlyIn3d, VrViewpoint } from '../../../xr/vr/VrViewpoint';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Button, IconButton, Slider, Toggle } from '../../../ui/controls';
import { IconPause, IconPlay, IconSliders } from '../../../ui/icons';
import { Text3D } from '../../../three/Text3D';
import { textureUrl } from '../../../three/assets';
import { useTextureSet } from '../../../three/textures';

// ------------------------- Constants -------------------------

const SUN_DIST = 22; // Sun is far to the +X side
const EARTH_R = 1.6;
const MOON_R = 0.43;
const MOON_ORBIT_R = 4.5; // distance from Earth to Moon (visual)
const ECLIPSE_TOL_DEG = 7; // angular tolerance for "eclipse possible"
const SHADOW_LEN = MOON_ORBIT_R + 6; // long enough to (visually) reach past Earth

// ------------------------- Astronomy helpers -------------------------

// Moon's orbital angle around Earth (theta_moon):
// 0 = Moon between Earth and Sun (New Moon), π/2 = first quarter,
// π = Moon opposite Sun (Full Moon), 3π/2 = third quarter.
// The phase angle (from new) equals theta_moon in our setup.

function phaseName(theta: number): string {
  const d = (((theta * 180) / Math.PI) % 360 + 360) % 360;
  if (d < 22.5 || d >= 337.5) return 'New Moon';
  if (d < 67.5) return 'Waxing Crescent';
  if (d < 112.5) return 'First Quarter';
  if (d < 157.5) return 'Waxing Gibbous';
  if (d < 202.5) return 'Full Moon';
  if (d < 247.5) return 'Waning Gibbous';
  if (d < 292.5) return 'Last Quarter';
  return 'Waning Crescent';
}

function illuminatedFraction(theta: number): number {
  return (1 - Math.cos(theta)) / 2;
}

function normDeg(theta: number): number {
  return (((theta * 180) / Math.PI) % 360 + 360) % 360;
}

// ------------------------- Scene -------------------------

const TEXTURES = { earth: textureUrl('earth.webp'), moon: textureUrl('moon.webp'), sun: textureUrl('sun.webp') };

function EclipsesScene({
  angleRef,
  showShadows,
  onDragAngle,
}: {
  angleRef: RefObject<number>;
  showShadows: boolean;
  onDragAngle: (angle: number) => void;
}) {
  const textures = useTextureSet(TEXTURES, ['earth', 'moon', 'sun']);
  const moonGroupRef = useRef<THREE.Group>(null);
  const moonMeshRef = useRef<THREE.Mesh>(null);
  const moonShadowRef = useRef<THREE.Mesh>(null);
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const draggingRef = useRef(false);
  const get = useThree((state) => state.get);
  const drag = useMemo(
    () => ({ plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), hit: new THREE.Vector3() }),
    [],
  );

  useFrame(() => {
    const angle = angleRef.current;
    const x = Math.cos(angle) * MOON_ORBIT_R;
    const z = Math.sin(angle) * MOON_ORBIT_R;
    moonGroupRef.current?.position.set(x, 0, z);
    moonShadowRef.current?.position.set(x - SHADOW_LEN / 2, 0, z);
    // Slowly rotate the Moon and the Sun for visual life.
    if (moonMeshRef.current) moonMeshRef.current.rotation.y += 0.001;
    if (sunMeshRef.current) sunMeshRef.current.rotation.y += 0.0005;
  });

  // Drag the Moon around its orbit: project the finger onto the orbit plane.
  useEffect(() => {
    const setControlsEnabled = (enabled: boolean) => {
      const controls = get().controls as { enabled?: boolean } | null;
      if (controls) controls.enabled = enabled;
    };
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const { gl, camera } = get();
      const rect = gl.domElement.getBoundingClientRect();
      drag.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      drag.ray.setFromCamera(drag.ndc, camera);
      if (!drag.ray.ray.intersectPlane(drag.plane, drag.hit)) return;
      // hit at (+R,0,0) → 0 (New Moon); (0,0,+R) → π/2 (first quarter)
      onDragAngle(Math.atan2(drag.hit.z, drag.hit.x));
    };
    const onUp = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setControlsEnabled(true); // give the camera back
      document.body.style.cursor = 'auto';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setControlsEnabled(true);
    };
  }, [get, drag, onDragAngle]);

  const startDrag = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    draggingRef.current = true;
    // Stop the camera from rotating while the Moon is being dragged.
    const controls = get().controls as { enabled?: boolean } | null;
    if (controls) controls.enabled = false;
    document.body.style.cursor = 'grabbing';
  };

  return (
    <>
      <ambientLight intensity={0.1} />
      {/* Directional light from the Sun direction (Sun is at +X far away). */}
      <directionalLight position={[SUN_DIST, 2, 0]} intensity={2.2} color="#fffaf0" />

      {/* Sun (visual only) */}
      <mesh ref={sunMeshRef} position={[SUN_DIST, 0, 0]}>
        <sphereGeometry args={[1.4, 48, 48]} />
        <meshBasicMaterial map={textures.sun} toneMapped={false} />
      </mesh>
      <mesh position={[SUN_DIST, 0, 0]}>
        <sphereGeometry args={[1.65, 32, 32]} />
        <meshBasicMaterial color="#FDB813" transparent opacity={0.2} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <Billboard position={[SUN_DIST, 1.9, 0]}>
        <Text3D fontSize={0.45} color="#ffe08a" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
          Sun
        </Text3D>
      </Billboard>

      {/* Earth (slight axial tilt for visual; not the focus of this scene) */}
      <mesh rotation={[0, 0, (23.44 * Math.PI) / 180]}>
        <sphereGeometry args={[EARTH_R, 64, 64]} />
        <meshStandardMaterial map={textures.earth} roughness={0.7} metalness={0} />
      </mesh>
      <Billboard position={[0, EARTH_R + 0.5, 0]}>
        <Text3D fontSize={0.4} color="#9bb3ff" anchorX="center" anchorY="bottom" outlineWidth={0.02} outlineColor="#000000">
          Earth
        </Text3D>
      </Billboard>

      {/* Moon orbit ring (a faint line) */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[MOON_ORBIT_R - 0.02, MOON_ORBIT_R + 0.02, 128]} />
        <meshBasicMaterial color="#5b9eff" transparent opacity={0.18} side={THREE.DoubleSide} />
      </mesh>

      {/* Moon (draggable) */}
      <group ref={moonGroupRef}>
        <mesh
          ref={moonMeshRef}
          onPointerDown={startDrag}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'grab';
          }}
          onPointerOut={() => {
            if (!draggingRef.current) document.body.style.cursor = 'auto';
          }}
        >
          <sphereGeometry args={[MOON_R, 48, 48]} />
          <meshStandardMaterial map={textures.moon} roughness={1} metalness={0} />
        </mesh>
        {/* A bigger invisible target so the small Moon is easy to grab with a finger */}
        <mesh onPointerDown={startDrag}>
          <sphereGeometry args={[MOON_R * 2.6, 16, 16]} />
          <meshBasicMaterial visible={false} />
        </mesh>
        <Billboard position={[0, MOON_R + 0.3, 0]}>
          <Text3D fontSize={0.3} color="#e0e0e0" anchorX="center" anchorY="bottom" outlineWidth={0.015} outlineColor="#000000">
            Moon (drag me)
          </Text3D>
        </Billboard>
      </group>

      {/* Shadow cones (stylised: real ones are extremely long and narrow) */}
      {showShadows && (
        <>
          {/* Moon's shadow, extending away from the Sun (−X); positioned every frame */}
          <mesh ref={moonShadowRef} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[MOON_R * 0.8, SHADOW_LEN, 24, 1, true]} />
            <meshBasicMaterial color="#000000" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {/* Earth's shadow */}
          <mesh position={[-SHADOW_LEN / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[EARTH_R * 1.4, SHADOW_LEN, 24, 1, true]} />
            <meshBasicMaterial color="#00003a" transparent opacity={0.45} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </>
      )}
    </>
  );
}

/** Orbits the Moon automatically while enabled. */
function AutoOrbit({ angleRef, enabled }: { angleRef: RefObject<number>; enabled: boolean }) {
  useFrame((_state, delta) => {
    if (enabled) angleRef.current = (angleRef.current + delta * 0.4) % (Math.PI * 2);
  });
  return null;
}

// ------------------------- Moon phase canvas (2D) -------------------------

function MoonPhaseCanvas({ theta, size = 72 }: { theta: number; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) / 2 - 6;
    const t = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    // Dark Moon base
    ctx.fillStyle = '#1a1a1f';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    // Illuminated part
    const isWaxing = t >= 0 && t <= Math.PI;
    const w = R * Math.cos(t); // signed horizontal semi-axis
    const absW = Math.abs(w);

    ctx.fillStyle = '#f0ecdc';
    ctx.beginPath();
    if (isWaxing) {
      ctx.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(cx, cy, absW, R, 0, Math.PI / 2, -Math.PI / 2, w > 0);
    } else {
      ctx.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, true);
      ctx.ellipse(cx, cy, absW, R, 0, Math.PI / 2, -Math.PI / 2, w > 0);
    }
    ctx.closePath();
    ctx.fill();

    // Outline
    ctx.strokeStyle = '#9bb3ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
  }, [theta]);

  return <canvas ref={canvasRef} width={size * 2} height={size * 2} style={{ width: size, height: size, display: 'block', flex: 'none' }} />;
}

// ------------------------- Page -------------------------

const QUICK_PHASES = [
  { label: 'New', val: 0 },
  { label: '1st Q', val: 90 },
  { label: 'Full', val: 180 },
  { label: '3rd Q', val: 270 },
];

export default function EclipsesMoonPhases() {
  const [moonAngle, setMoonAngle] = useState(Math.PI / 4); // waxing crescent
  const [showShadows, setShowShadows] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const angleRef = useRef(Math.PI / 4);
  // Portrait phones are narrow: start further back so the Moon's whole orbit fits.
  const portrait = useMediaQuery('(orientation: portrait)');

  // The scene moves the Moon every frame from angleRef; the panels refresh a
  // few times per second while it moves.
  useEffect(() => {
    if (!autoRotate) return;
    const id = window.setInterval(() => setMoonAngle(angleRef.current), 100);
    return () => window.clearInterval(id);
  }, [autoRotate]);

  const lastDragUpdate = useRef(0);
  const onDragAngle = useMemo(
    () => (angle: number) => {
      angleRef.current = angle;
      const now = performance.now();
      if (now - lastDragUpdate.current > 60) {
        lastDragUpdate.current = now;
        setMoonAngle(angle);
      }
    },
    [],
  );
  const setAngle = (angle: number) => {
    angleRef.current = angle;
    setMoonAngle(angle);
  };

  const deg = normDeg(moonAngle);
  const solarEclipse = deg < ECLIPSE_TOL_DEG || deg > 360 - ECLIPSE_TOL_DEG;
  const lunarEclipse = Math.abs(deg - 180) < ECLIPSE_TOL_DEG;
  const pct = Math.round(illuminatedFraction(moonAngle) * 100);

  return (
    <ModuleShell title="Moon & eclipses" subtitle="Drag the Moon around the Earth" backTo="/space" topic="space">
      <XRViewer camera={{ position: [-2, 6, 12], fov: 50, near: 0.01, far: 5000 }}>
        <CameraPose key={portrait ? 'portrait' : 'landscape'} position={portrait ? [-3, 10, 20] : [-2, 6, 12]} />
        <EclipsesScene angleRef={angleRef} showShadows={showShadows} onDragAngle={onDragAngle} />
        <AutoOrbit angleRef={angleRef} enabled={autoRotate} />
        {/* Magic Window and VR: the Earth and the Moon's orbit ahead, the Sun to your right. */}
        <VrViewpoint position={[-2, 2, 10]} />
        <OnlyIn3d>
          <OrbitControls enablePan enableZoom enableRotate minDistance={3} maxDistance={40} target={[0, 0, 0]} makeDefault regress />
        </OnlyIn3d>
      </XRViewer>

      <div className="hud-top">
        <div className="hud-card glass" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MoonPhaseCanvas theta={moonAngle} />
          <div>
            <div style={{ fontSize: 'var(--fs-lg)', fontWeight: 600, color: 'var(--text)' }}>{phaseName(moonAngle)}</div>
            <div>Seen from Earth · {pct}% lit</div>
          </div>
        </div>
        {solarEclipse && <div className="hint glass hint--alert">Solar eclipse possible: the Moon&apos;s shadow can reach Earth</div>}
        {lunarEclipse && <div className="hint glass hint--alert">Lunar eclipse possible: the Moon is in Earth&apos;s shadow</div>}
      </div>

      {!controlsOpen && (
        <div className="hud-bottom">
          <div className="dock">
            <Button
              variant={autoRotate ? 'primary' : 'default'}
              icon={autoRotate ? <IconPause size={18} /> : <IconPlay size={18} />}
              onClick={() => setAutoRotate(!autoRotate)}
            >
              {autoRotate ? 'Pause' : 'Orbit the Moon'}
            </Button>
            <span className="dock__sep" />
            <IconButton label="Controls" onClick={() => setControlsOpen(true)}>
              <IconSliders />
            </IconButton>
          </div>
        </div>
      )}

      {controlsOpen && (
        <BottomSheet title="Eclipses & Moon phases" subtitle={`Moon position ${deg.toFixed(0)}°`} onClose={() => setControlsOpen(false)}>
          <Slider
            label="Moon position"
            value={Math.round(deg)}
            min={0}
            max={360}
            onChange={(value) => setAngle((value * Math.PI) / 180)}
            format={(value) => `${value}°`}
            ticks={['New', '1st Q', 'Full', '3rd Q', 'New']}
          />
          <div className="btn-row" style={{ margin: '4px 0 10px' }}>
            {QUICK_PHASES.map((b) => (
              <Button key={b.label} onClick={() => setAngle((b.val * Math.PI) / 180)}>
                {b.label}
              </Button>
            ))}
          </div>
          <Toggle label="Show shadow cones" checked={showShadows} onChange={setShowShadows} />
          <Toggle label="Orbit the Moon automatically" checked={autoRotate} onChange={setAutoRotate} />
          <p className="field__hint">
            Tip: drag the Moon in the 3D view. Eclipses only happen when the Moon is nearly lined up with the Sun and Earth.
          </p>
        </BottomSheet>
      )}
    </ModuleShell>
  );
}
