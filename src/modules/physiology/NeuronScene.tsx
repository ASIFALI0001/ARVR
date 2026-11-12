// A nerve cell (Versal's neuron model, CC BY 4.0) firing: signals gather in the
// dendrites, the cell body fires, and the pulse jumps from gap to gap (nodes of
// Ranvier) between the myelin sheaths down to the axon terminals.
import { use, useEffect, useMemo, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Color, MeshStandardMaterial, Vector3, type Mesh, type WebGLProgramParametersWithUniforms } from 'three';
import { loadGLTF } from '../../three/gltf';
import { haptic, isTap } from '../../three/interaction';
import { CameraRig, Label3D, StudioLights } from '../anatomy/sceneKit';
import { frameBox, spreadLabels, type LabelSpec } from '../anatomy/sceneUtils';
import type { PartInfo } from './common';
import { CLOSE_UPS, isShot } from './physio';

// Along the cell, in metres from its centre (the model is 42 cm long): dendrites at
// -0.21, cell body at -0.16, six myelin sheaths with gaps between them, terminals at +0.21.
const DENDRITES = -0.21;
const SOMA = -0.158;
const NODES = [-0.136, -0.0929, -0.045, 0.0013, 0.0441, 0.0862, 0.129];
const TERMINALS = 0.21;

/** Where the signal is (s along the cell), how wide and how bright, at a point in the cycle. */
function pulseAt(cycle: number): { s: number; width: number; strength: number } {
  if (cycle < 0.2) return { s: DENDRITES + ((SOMA - DENDRITES) * cycle) / 0.2, width: 0.014, strength: 0.75 };
  if (cycle < 0.3) return { s: SOMA, width: 0.022, strength: 1 };
  if (cycle < 0.75) {
    const i = Math.min(NODES.length - 1, Math.floor(((cycle - 0.3) / 0.45) * NODES.length));
    return { s: NODES[i], width: 0.007, strength: 1.2 };
  }
  if (cycle < 0.9) return { s: NODES[NODES.length - 1] + ((TERMINALS - NODES[NODES.length - 1]) * (cycle - 0.75)) / 0.15, width: 0.02, strength: 0.9 };
  return { s: TERMINALS, width: 0.02, strength: Math.max(0, 1 - (cycle - 0.9) / 0.1) * 0.9 };
}

const COLORS: Record<string, string> = {
  neuron_cell: '#b8a7de',
  neuron_myelin: '#efe5d1',
  neuron_nucleus: '#7e6cc2',
};

/** Standard material + a travelling glow (s = distance along the cell = -world y, it stands upright). */
function signalMaterial(color: string, uniforms: { pulse: { value: Vector3 }; tint: { value: Color } }) {
  const material = new MeshStandardMaterial({ color, roughness: 0.5, metalness: 0 });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uPulse = uniforms.pulse;
    shader.uniforms.uTint = uniforms.tint;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAlong;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvAlong = -(modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAlong;\nuniform vec3 uPulse;\nuniform vec3 uTint;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float signalD = (vAlong - uPulse.x) / uPulse.y;
        totalEmissiveRadiance += uTint * uPulse.z * exp(-signalD * signalD);`,
      );
  };
  material.customProgramCacheKey = () => 'neuron-signal';
  return material;
}

const NEURON_INFO: Record<string, PartInfo> = {
  dendrites: {
    title: 'Dendrites',
    text: 'Branches that collect signals from other nerve cells. One neuron can receive signals from thousands of others.',
  },
  body: {
    title: 'Cell body',
    text: 'It holds the nucleus and adds up the incoming signals. If they are strong enough, it fires an electrical pulse, an action potential, down the axon.',
  },
  axon: {
    title: 'Axon',
    text: 'A long cable that carries the pulse away from the cell body. Some axons in your body are over a metre long.',
  },
  myelin: {
    title: 'Myelin sheath',
    text: 'Fatty insulation wrapped around the axon by Schwann cells. It makes signals travel many times faster.',
    facts: ['In well-insulated nerves, signals reach about 120 metres per second.'],
  },
  node: {
    title: 'Node of Ranvier',
    text: 'A small gap in the myelin. The signal jumps from gap to gap, which is much faster than creeping along the whole axon.',
  },
  terminals: {
    title: 'Axon terminals',
    text: 'The ends of the axon. They release chemical messengers (neurotransmitters) that cross a tiny gap, the synapse, to the next cell.',
  },
  schwann: {
    title: 'Schwann cell',
    text: 'The small round body is the nucleus of a Schwann cell, the cell that wraps the axon in myelin.',
  },
};

/** Which part a point on the cell is, from where it lies along the cell. */
function partAt(material: string, s: number): string {
  if (material === 'neuron_myelin') return 'myelin';
  if (material === 'neuron_nucleus') return s > 0.14 ? 'terminals' : 'schwann';
  if (s < SOMA - 0.012) return 'dendrites';
  if (s < NODES[0]) return 'body';
  if (s > NODES[NODES.length - 1] + 0.004) return 'terminals';
  return NODES.some((n) => Math.abs(n - s) < 0.006) ? 'node' : 'axon';
}

export function NeuronScene({ labels, onInfo }: { labels: boolean; onInfo: (info: PartInfo) => void }) {
  const [shot] = useState(isShot);
  const gltf = use(loadGLTF(CLOSE_UPS.neuron));
  const uniforms = useMemo(() => ({ pulse: { value: new Vector3(0, 0.01, 0) }, tint: { value: new Color('#62f0ff') } }), []);

  // Our own materials (colour per part + the travelling signal).
  const materials = useMemo(() => {
    const list: Record<string, MeshStandardMaterial> = {};
    for (const [name, color] of Object.entries(COLORS)) list[name] = signalMaterial(color, uniforms);
    return list;
  }, [uniforms]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);

  // Stand it upright (dendrites up) and apply the materials.
  const scene = useMemo(() => {
    const root = gltf.scene;
    root.rotation.set(0, 0, -Math.PI / 2);
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // The scene is cached and reused: after the first visit its meshes carry our materials.
      const name = String(mesh.userData.part ?? (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).name);
      mesh.userData.part = name;
      mesh.material = materials[name] ?? materials.neuron_cell;
    });
    root.updateMatrixWorld(true);
    return root;
  }, [gltf, materials]);

  // One pulse every 3 s.
  useFrame(({ clock }) => {
    const { s, width, strength } = pulseAt((clock.elapsedTime / 3) % 1);
    uniforms.pulse.value.set(s, width, strength);
  });

  // Label anchors on the cell itself: the middle of a part's vertices at a point along the cell.
  const specs = useMemo<LabelSpec[]>(() => {
    const points: Record<string, Vector3[]> = {};
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const position = mesh.geometry.getAttribute('position');
      const list = (points[String(mesh.userData.part)] ??= []);
      for (let i = 0; i < position.count; i++) list.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    });
    const at = (part: string, s: number): [number, number, number] => {
      const all = points[part] ?? [];
      for (let width = 0.003; width < 0.05; width *= 2) {
        const near = all.filter((p) => Math.abs(-p.y - s) < width);
        if (near.length) {
          const mid = near.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(near.length);
          return [mid.x, -s, mid.z];
        }
      }
      return [0, -s, 0];
    };
    return spreadLabels([
      { key: 'dendrites', text: 'Dendrites', anchor: at('neuron_cell', -0.19), side: -1, lift: 0 },
      { key: 'body', text: 'Cell body', anchor: at('neuron_cell', SOMA), side: 1, lift: 0 },
      { key: 'myelin', text: 'Myelin sheath', anchor: at('neuron_myelin', (NODES[1] + NODES[2]) / 2), side: -1, lift: 0 },
      { key: 'node', text: 'Node of Ranvier', anchor: at('neuron_cell', NODES[2]), side: 1, lift: 0 },
      { key: 'axon', text: 'Axon', anchor: at('neuron_cell', NODES[4]), side: -1, lift: 0 },
      { key: 'terminals', text: 'Axon terminals', anchor: at('neuron_cell', 0.19), side: 1, lift: 0 },
    ]);
  }, [scene]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event)) return;
    event.stopPropagation();
    haptic();
    // Along the cell = down the screen, in the scene's own space (it is moved and scaled in AR).
    const local = scene.parent ? scene.parent.worldToLocal(event.point.clone()) : event.point;
    const part = partAt(String(event.object.userData.part ?? ''), -local.y);
    onInfo(NEURON_INFO[part]);
  };

  const frame = frameBox([-0.08, -0.22, -0.08], [0.08, 0.22, 0.08]);
  return (
    <>
      <StudioLights />
      <primitive object={scene} onClick={handleClick} />
      {labels && specs.map((spec) => <Label3D key={spec.key} spec={spec} onTap={() => onInfo(NEURON_INFO[spec.key])} />)}
      <CameraRig frame={frame} margin={shot ? 1.05 : 1.16} minDistance={0.05} />
    </>
  );
}
