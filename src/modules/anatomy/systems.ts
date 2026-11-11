// The six Z-Anatomy body systems of the Anatomy Atlas, plus the colour and a
// short explanation for every tissue type the model pipeline assigns.

export type SystemId = 'skeleton' | 'muscles' | 'nerves' | 'vessels' | 'organs' | 'insertions';

export interface SystemDef {
  id: SystemId;
  /** Title in the stepper. */
  name: string;
  /** Short label on the chip. */
  chip: string;
  /** Chip dot + accents. */
  color: string;
  /** Two lines under the title in the stepper. */
  description: string;
  /** Inside (0) → outside: see-through layers are drawn in this order. */
  depth: number;
  /** Shown together with this system (the attachments sit on the bones). */
  requires?: SystemId;
}

export const SYSTEMS: readonly SystemDef[] = [
  {
    id: 'skeleton',
    name: 'Skeleton',
    chip: 'Skeleton',
    color: '#eadfc8',
    depth: 3,
    description: '206 bones give the body its shape, protect the organs and let muscles move us. Cartilage and ligaments hold the joints together.',
  },
  {
    id: 'muscles',
    name: 'Muscles',
    chip: 'Muscles',
    color: '#e0524a',
    depth: 5,
    description: 'About 600 muscles pull on the bones to move us. The white cords at their ends are tendons.',
  },
  {
    id: 'nerves',
    name: 'Nervous system',
    chip: 'Nerves',
    color: '#f5cd4f',
    depth: 2,
    description: 'The brain, spinal cord and nerves carry signals around the body at up to 120 metres per second.',
  },
  {
    id: 'vessels',
    name: 'Heart & blood vessels',
    chip: 'Heart & vessels',
    color: '#ff6b81',
    depth: 1,
    description: 'The heart pumps blood out through arteries (red) and back through veins (blue).',
  },
  {
    id: 'organs',
    name: 'Organs',
    chip: 'Organs',
    color: '#f0a07a',
    depth: 0,
    description: 'Organs for breathing, digestion, cleaning the blood and making hormones. Try Explode to pull them apart.',
  },
  {
    id: 'insertions',
    name: 'Muscle attachments',
    chip: 'Attachments',
    color: '#7aa2ff',
    depth: 4,
    requires: 'skeleton',
    description: 'Where muscles grip the bones: red = origin (the end that stays still), blue = insertion (the end that moves).',
  },
];

export const SYSTEM_IDS: readonly SystemId[] = SYSTEMS.map((s) => s.id);

export function systemDef(id: SystemId): SystemDef {
  return SYSTEMS.find((s) => s.id === id) ?? SYSTEMS[0];
}

export function isSystemId(value: string): value is SystemId {
  return (SYSTEM_IDS as readonly string[]).includes(value);
}

interface TissueDef {
  /** sRGB colour of the part. */
  color: string;
  /** Shown under the name of a part that has no card of its own. */
  label: string;
  info: string;
}

const BRAIN_INFO = 'Part of the brain. Billions of nerve cells here process what we sense, think and do.';
const EYE_INFO = 'Part of the eye, which focuses light onto the retina and turns it into nerve signals.';

export const TISSUES: Record<string, TissueDef> = {
  // Skeleton
  bone: { color: '#e9dcc1', label: 'Bone', info: 'Bones are living tissue: they store calcium, make blood cells in their marrow and repair themselves when they break.' },
  cartilage: { color: '#b8d2d6', label: 'Cartilage', info: 'Smooth, rubbery tissue that cushions joints and gives shape to the nose, ears and airways.' },
  teeth: { color: '#f7f3e8', label: 'Tooth', info: 'Teeth are covered in enamel, the hardest substance in the body.' },
  capsule: { color: '#d5c6aa', label: 'Joint capsule', info: 'A sleeve around a joint that holds the slippery fluid that lets the joint move smoothly.' },
  ligament: { color: '#d9d0bb', label: 'Ligament', info: 'A tough band that ties bone to bone and keeps a joint stable.' },
  fat: { color: '#efcf72', label: 'Fat pad', info: 'A cushion of fat that protects the joint.' },
  // Muscles
  muscle: { color: '#8c241f', label: 'Muscle', info: 'A skeletal muscle. Muscles can only pull, never push, so they work in pairs.' },
  tendon: { color: '#e8e2d2', label: 'Tendon', info: 'A strong cord that connects a muscle to a bone.' },
  // Nervous system
  nerve: { color: '#f2c94c', label: 'Nerve', info: 'A bundle of nerve fibres that carries signals between the body and the brain or spinal cord.' },
  cord: { color: '#f3d98a', label: 'Spinal cord', info: 'The spinal cord carries messages between the brain and the body.' },
  brain: { color: '#e7b3aa', label: 'Brain (grey matter)', info: BRAIN_INFO },
  whitematter: { color: '#f2e8de', label: 'Brain (white matter)', info: 'White matter is made of nerve fibres that connect different parts of the brain.' },
  cerebellum: { color: '#d99a8e', label: 'Cerebellum', info: 'The cerebellum coordinates balance and movement.' },
  nucleus: { color: '#b98376', label: 'Deep brain', info: BRAIN_INFO },
  csf: { color: '#72c5e8', label: 'Brain fluid space', info: 'A cavity filled with cerebrospinal fluid, which cushions the brain.' },
  plexus: { color: '#c4544a', label: 'Choroid plexus', info: 'Blood vessels inside the ventricles that make the fluid around the brain.' },
  dura: { color: '#d8c6ab', label: 'Protective membrane', info: 'A tough layer that wraps and protects the brain and spinal cord.' },
  membrane: { color: '#e1cfbf', label: 'Membrane', info: 'A thin sheet of tissue.' },
  ear: { color: '#e9dcc1', label: 'Inner ear', info: 'Part of the inner ear, which senses sound and balance.' },
  eye: { color: '#f4f3ee', label: 'Eye', info: EYE_INFO },
  iris: { color: '#5d82aa', label: 'Eye', info: EYE_INFO },
  cornea: { color: '#cfe6f0', label: 'Eye', info: EYE_INFO },
  mucosa: { color: '#e3a49b', label: 'Lining', info: 'A moist lining that protects the inside of a tube or cavity.' },
  // Heart and vessels
  artery: { color: '#d23b30', label: 'Artery', info: 'Arteries carry blood away from the heart, under high pressure.' },
  vein: { color: '#2f5fbf', label: 'Vein', info: 'Veins bring blood back to the heart. Many have valves so the blood cannot flow backwards.' },
  heart: { color: '#b13a33', label: 'Heart', info: 'Part of the heart, the muscular pump of the circulation.' },
  valve: { color: '#ead7c5', label: 'Heart valve', info: 'Heart valves open and close with every beat so blood only flows one way.' },
  // Organs
  liver: { color: '#7d2e24', label: 'Liver', info: 'Part of the liver.' },
  gallbladder: { color: '#4f7f2e', label: 'Gallbladder', info: 'Stores bile, which helps digest fat.' },
  stomach: { color: '#d9867a', label: 'Stomach', info: 'Part of the stomach.' },
  esophagus: { color: '#cf8a80', label: 'Oesophagus', info: 'The food pipe.' },
  intestine: { color: '#e5a38f', label: 'Intestine', info: 'Part of the intestines, where food is digested and absorbed.' },
  colon: { color: '#c98a6e', label: 'Large intestine', info: 'Part of the large intestine, which absorbs water.' },
  pancreas: { color: '#e9c27f', label: 'Pancreas', info: 'Makes digestive juices and the hormone insulin.' },
  spleen: { color: '#70293d', label: 'Spleen', info: 'Filters the blood and helps fight infection.' },
  kidney: { color: '#8d3030', label: 'Kidney', info: 'Kidneys filter the blood and make urine.' },
  adrenal: { color: '#e0a63c', label: 'Adrenal gland', info: 'Makes hormones such as adrenaline.' },
  ureter: { color: '#e4bf90', label: 'Urinary tract', info: 'Carries urine.' },
  bladder: { color: '#e1b19c', label: 'Urinary bladder', info: 'Stores urine.' },
  lung: { color: '#e89c9a', label: 'Lung', info: 'Part of the lungs, where oxygen enters the blood.' },
  airway: { color: '#e8d3bf', label: 'Airway', info: 'Carries air to and from the lungs.' },
  thymus: { color: '#ebd2b1', label: 'Thymus', info: 'Trains white blood cells to fight infection.' },
  thyroid: { color: '#b5524c', label: 'Thyroid', info: 'Makes hormones that set the speed of the body’s chemistry.' },
  tongue: { color: '#d97b74', label: 'Tongue', info: 'A muscular organ for tasting, chewing, swallowing and speaking.' },
  gums: { color: '#e59b9b', label: 'Gums', info: 'Soft tissue that holds the teeth.' },
  salivary: { color: '#e6c59c', label: 'Salivary gland', info: 'Makes saliva, which starts digestion.' },
  reproductive: { color: '#d89b8d', label: 'Reproductive organ', info: 'Part of the reproductive system.' },
  peritoneum: { color: '#f0dcb6', label: 'Mesentery', info: 'A thin sheet that holds the intestines in place and carries their blood vessels.' },
  gland: { color: '#e6c08d', label: 'Gland', info: 'A gland makes substances such as hormones or digestive juices.' },
  duct: { color: '#e6d29b', label: 'Duct', info: 'A small tube that carries a fluid.' },
  organ: { color: '#c56c5d', label: 'Organ', info: 'An internal organ.' },
  // Attachments
  origin: { color: '#d8463c', label: 'Muscle origin', info: 'Where a muscle starts, usually on the bone that stays still.' },
  insertion: { color: '#3f73da', label: 'Muscle insertion', info: 'Where a muscle ends, on the bone it moves.' },
};

export const DEFAULT_TISSUE: TissueDef = { color: '#c9b9a9', label: 'Body part', info: 'A part of the body.' };

export function tissueDef(id: string): TissueDef {
  return TISSUES[id] ?? DEFAULT_TISSUE;
}
