// The 3D interface of Cardboard and headset VR, where the page cannot be seen or touched:
// a small floating menu below eye level (Recenter, Exit VR) and an info card for what
// was selected. Both are selected by looking at them (Cardboard) or pointing (headset).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Shape, ShapeGeometry, Vector3, type Group, type Vector3Tuple } from 'three';
import { Text3D } from '../../three/Text3D';
import { angleDelta, headingOf, type VrCamera } from './vrCamera';
import { shortText, useVrCard } from './vrCard';

const ORDER = 900; // drawn over the scene
const PANEL = '#141619';
const BUTTON = '#24272d';
const BUTTON_ON = '#3b3f47';
const TEXT = '#f2f3f5';
const TEXT_2 = '#a4aab5';

/** A flat rounded rectangle, centred. */
function roundedRect(width: number, height: number, radius: number): ShapeGeometry {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  const shape = new Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return new ShapeGeometry(shape, 6);
}

function useRoundedRect(width: number, height: number, radius: number): ShapeGeometry {
  const geometry = useMemo(() => roundedRect(width, height, radius), [width, height, radius]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

const flat = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;

interface PanelButtonProps {
  label: string;
  width: number;
  height: number;
  position: Vector3Tuple;
  onSelect: () => void;
}

/** A button in the 3D interface: it lights up while you look at (or point to) it. */
function PanelButton({ label, width, height, position, onSelect }: PanelButtonProps) {
  const [over, setOver] = useState(false);
  const geometry = useRoundedRect(width, height, height / 2);
  return (
    <group position={position}>
      <mesh
        geometry={geometry}
        renderOrder={ORDER + 1}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          onSelect();
        }}
        onPointerOver={() => setOver(true)}
        onPointerOut={() => setOver(false)}
      >
        <meshBasicMaterial color={over ? BUTTON_ON : BUTTON} opacity={0.96} {...flat} />
      </mesh>
      <Text3D position={[0, 0, 0.001]} fontSize={height * 0.42} color={TEXT} anchorX="center" anchorY="middle" renderOrder={ORDER + 2}>
        {label}
        <meshBasicMaterial {...flat} />
      </Text3D>
    </group>
  );
}

const MENU_DISTANCE = 0.85; // metres
const MENU_PITCH = -0.8; // radians below eye level (about 46°: out of view until you look down)

/** Recenter and Exit VR, floating below eye level. It follows your turns, and stays put while you look down at it. */
export function VrMenu({ cam, onExit }: { cam: VrCamera; onExit: () => void }) {
  const groupRef = useRef<Group>(null);
  const yawRef = useRef<number | null>(null);
  const eye = useMemo(() => new Vector3(), []);
  const dir = useMemo(() => new Vector3(), []);

  useFrame(({ camera }, delta) => {
    const group = groupRef.current;
    if (!group) return;
    camera.getWorldPosition(eye);
    camera.getWorldDirection(dir);
    const heading = headingOf(dir);
    const pitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
    if (yawRef.current == null) yawRef.current = heading;
    else if (pitch > -0.35) yawRef.current += angleDelta(yawRef.current, heading) * (1 - Math.exp(-delta * 2.5));
    const yaw = yawRef.current;
    const scale = cam.uiScale();
    const d = MENU_DISTANCE * scale;
    group.position.set(eye.x - Math.sin(yaw) * Math.cos(MENU_PITCH) * d, eye.y + Math.sin(MENU_PITCH) * d, eye.z - Math.cos(yaw) * Math.cos(MENU_PITCH) * d);
    group.lookAt(eye);
    group.scale.setScalar(scale);
  });

  return (
    <group ref={groupRef}>
      <PanelButton label="Recenter" width={0.2} height={0.07} position={[-0.115, 0, 0]} onSelect={() => cam.recenter()} />
      <PanelButton label="Exit VR" width={0.2} height={0.07} position={[0.115, 0, 0]} onSelect={onExit} />
    </group>
  );
}

const CARD_DISTANCE = 1.0; // metres
const CARD_PITCH = -0.38; // below eye level (about 22°), so the model above stays in view
const CARD_WIDTH = 0.64;
const PAD = 0.04;
const TITLE = 0.042;
const SUBTITLE = 0.026;
const BODY = 0.028;
const CLOSE_H = 0.065;

interface TextBounds {
  textRenderInfo?: { blockBounds?: number[] };
}

/** Height of laid-out 3D text (it wraps), reported once its layout is ready. */
function useTextHeight(initial: number): [number, (text: TextBounds) => void] {
  const [height, setHeight] = useState(initial);
  const onSync = useMemo(
    () => (text: TextBounds) => {
      const bounds = text.textRenderInfo?.blockBounds;
      if (bounds) setHeight(bounds[3] - bounds[1]);
    },
    [],
  );
  return [height, onSync];
}

/** The selected part's card: below what you look at when it opens; it stays there while it is open (new parts update it). */
export function VrInfoCard({ cam }: { cam: VrCamera }) {
  const card = useVrCard();
  const groupRef = useRef<Group>(null);
  const [titleHeight, onTitle] = useTextHeight(TITLE * 1.2);
  const [subtitleHeight, onSubtitle] = useTextHeight(SUBTITLE * 1.2);
  const [bodyHeight, onBody] = useTextHeight(0.2);
  const eye = useMemo(() => new Vector3(), []);
  const dir = useMemo(() => new Vector3(), []);

  // From the top: title, subtitle, text, Close.
  const subtitleH = card?.subtitle ? 0.008 + subtitleHeight : 0;
  const height = PAD + titleHeight + subtitleH + 0.024 + bodyHeight + 0.03 + CLOSE_H + PAD;
  const background = useRoundedRect(CARD_WIDTH, height, 0.03);

  useFrame(({ camera }) => {
    const group = groupRef.current;
    // Placed when it opens (hidden until then); a card that closes and opens again is placed again.
    if (!group || !card || group.visible) return;
    camera.getWorldPosition(eye);
    camera.getWorldDirection(dir);
    const yaw = headingOf(dir);
    const scale = cam.uiScale();
    const d = CARD_DISTANCE * scale;
    group.position.set(eye.x - Math.sin(yaw) * Math.cos(CARD_PITCH) * d, eye.y + Math.sin(CARD_PITCH) * d, eye.z - Math.cos(yaw) * Math.cos(CARD_PITCH) * d);
    group.lookAt(eye);
    group.scale.setScalar(scale);
    group.visible = true;
  });

  if (!card) return null;
  const top = height / 2 - PAD;
  const left = -CARD_WIDTH / 2 + PAD;
  const textWidth = CARD_WIDTH - 2 * PAD;
  const bodyTop = top - titleHeight - subtitleH - 0.024;
  return (
    <group ref={groupRef} visible={false}>
      {/* The card hides what is behind it from the gaze and from controller rays. */}
      <mesh geometry={background} renderOrder={ORDER} userData={{ gazeBlock: true }} onClick={(event: ThreeEvent<MouseEvent>) => event.stopPropagation()}>
        <meshBasicMaterial color={PANEL} opacity={0.94} {...flat} />
      </mesh>
      <Text3D position={[left, top, 0.001]} fontSize={TITLE} lineHeight={1.15} maxWidth={textWidth} color={TEXT} anchorX="left" anchorY="top" renderOrder={ORDER + 2} onSync={onTitle}>
        {card.title}
        <meshBasicMaterial {...flat} />
      </Text3D>
      {card.subtitle && (
        <Text3D position={[left, top - titleHeight - 0.008, 0.001]} fontSize={SUBTITLE} maxWidth={textWidth} color={TEXT_2} anchorX="left" anchorY="top" renderOrder={ORDER + 2} onSync={onSubtitle}>
          {card.subtitle}
          <meshBasicMaterial {...flat} />
        </Text3D>
      )}
      <Text3D
        position={[left, bodyTop, 0.001]}
        fontSize={BODY}
        lineHeight={1.35}
        maxWidth={textWidth}
        color={TEXT}
        anchorX="left"
        anchorY="top"
        renderOrder={ORDER + 2}
        onSync={onBody}
      >
        {shortText(card.text)}
        <meshBasicMaterial {...flat} />
      </Text3D>
      {card.close && <PanelButton label="Close" width={0.2} height={CLOSE_H} position={[0, -height / 2 + PAD + CLOSE_H / 2, 0.002]} onSelect={() => card.close?.()} />}
    </group>
  );
}
