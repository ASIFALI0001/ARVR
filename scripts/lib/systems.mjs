// Which Z-Anatomy file feeds which body system, what to keep from it, and how
// each kept piece is coloured (its "tissue"). Used by scripts/build-models.mjs.
//
// The Z-Anatomy files are cumulative (the skeleton is repeated in most of them),
// so systems are processed in this order and a structure that an earlier system
// already kept is dropped from the later ones.

export const SYSTEMS = [
  // Bones, cartilage, joints, ligaments, teeth.
  { id: 'skeleton', source: 'arthrology', budget: 130_000 },
  // Skeletal muscles + tendons only (the eyes in this file belong to the nervous system).
  { id: 'muscles', source: 'myology', budget: 140_000, keepMaterial: /^(Muscles|Tendon)/ },
  // Brain, spinal cord, nerves, eyes, inner ear. (Its few foot arteries belong to the vessels;
  // the choroid plexus and the venous sinuses of the brain stay.)
  {
    id: 'nerves',
    source: 'neurology',
    budget: 100_000,
    skip: (name, material) => /^(Artery|Vein)/.test(material) && !/plexus|sinus/i.test(name),
    // The plantar nerves of the foot are named after the arteries they follow.
    rename: (name) => name.replace(/plantar digital arteries/, 'plantar digital nerves').replace(/plantar artery/, 'plantar nerve'),
  },
  // Heart, arteries, veins.
  { id: 'vessels', source: 'angiology', budget: 110_000 },
  // Digestive, respiratory, urinary, reproductive organs + glands.
  { id: 'organs', source: 'splanchnology', budget: 75_000 },
  // Where muscles attach to bones (origin = red, insertion = blue).
  { id: 'insertions', source: 'insertions', budget: 40_000, keepMaterial: /^Muscular_/, liftMm: 0.8 },
];

/** Objects whose OBJ name is a leftover Blender default ("Sphere"). Keyed by raw name. */
export const RENAME = {
  'Sphere_Sphere.079': 'Spinal cord',
  'Sphere.001_Sphere.079': 'Spinal cord',
};

/** Display name for pieces that have no readable name, by tissue. */
export const UNNAMED = {
  artery: 'Artery',
  vein: 'Vein',
  nerve: 'Nerve',
};

// [name pattern, tissue] — checked first; the first match wins.
const NAME_RULES = {
  skeleton: [
    [/fat pad/i, 'fat'],
    [/menisc|symphysis|intervertebral disc|cartilage/i, 'cartilage'],
    [/capsule/i, 'capsule'],
    [/ligament|membrane|retinaculum/i, 'ligament'],
  ],
  muscles: [[/aponeurosis/i, 'tendon']],
  nerves: [
    [/spinal cord/i, 'cord'],
    [/dura|tentorium|falx|arachnoid/i, 'dura'],
    [/cochlea|vestibule|semicircular|labyrinth/i, 'ear'],
    [/tympanic membrane/i, 'membrane'],
    [/choroid plexus/i, 'plexus'],
    [/sinus/i, 'vein'],
    [/lacrimal/i, 'mucosa'],
    [/\blens\b/i, 'cornea'],
    [/zonular|ciliary/i, 'iris'],
  ],
  vessels: [],
  organs: [
    [/gallbladder|cystic duct|bile duct|hepatic duct/i, 'gallbladder'],
    [/liver|hepatic/i, 'liver'],
    [/kidney|renal/i, 'kidney'],
    [/suprarenal|adrenal/i, 'adrenal'],
    [/spleen/i, 'spleen'],
    [/stomach|pylor|cardia\b/i, 'stomach'],
    [/oesophag|esophag/i, 'esophagus'],
    [/colon|caecum|cecum|rectum|appendix|taenia|anal canal/i, 'colon'],
    [/intestine|duodenum|jejunum|ileum/i, 'intestine'],
    [/pancrea/i, 'pancreas'],
    [/lung|pleura/i, 'lung'],
    [/trachea|bronch|larynx|epiglottis|thyroid cartilage|cricoid/i, 'airway'],
    [/thymus/i, 'thymus'],
    [/thyroid|parathyroid/i, 'thyroid'],
    [/urinary bladder|\bbladder/i, 'bladder'],
    [/ureter|urethra/i, 'ureter'],
    [/tongue/i, 'tongue'],
    [/gingiva/i, 'gums'],
    [/parotid|submandibular|sublingual|salivary/i, 'salivary'],
    [/prostate|seminal|epididym|ductus deferens|ejaculatory|testis|scrotum|penis|uterus|ovary|vagina|uterine/i, 'reproductive'],
    [/mesocolon|mesentery|meso-|omentum|peritoneum/i, 'peritoneum'],
    [/pharynx|palate|tonsil/i, 'mucosa'],
  ],
  insertions: [],
};

// [material pattern, tissue] — the fallback when no name rule matched.
const MATERIAL_RULES = {
  skeleton: [
    [/^(Bone|Suture)/, 'bone'],
    [/^Cartilage/, 'cartilage'],
    [/^Ligament/, 'ligament'],
    [/^Articular_capsule/, 'capsule'],
    [/^Teeth/, 'teeth'],
    [/^Fat/, 'fat'],
    [/.*/, 'ligament'], // "None": the cruciate ligaments
  ],
  muscles: [
    [/^Tendon/, 'tendon'],
    [/.*/, 'muscle'],
  ],
  nerves: [
    [/^Nerve/, 'nerve'],
    [/^Brain/, 'brain'],
    [/^White_matter/, 'whitematter'],
    [/^Cerebellum/, 'cerebellum'],
    [/^(Nucleus|\(null\))/, 'nucleus'],
    [/^LCR/, 'csf'],
    [/^Eye/, 'eye'],
    [/^Iris/, 'iris'],
    [/^Cornea/, 'cornea'],
    [/^Artery/, 'artery'],
    [/^Vein/, 'vein'],
    [/^Mucosa/, 'mucosa'],
    [/^Bone/, 'ear'],
    [/^Ligament/, 'membrane'],
    [/.*/, 'dura'],
  ],
  vessels: [
    [/^Muscles/, 'heart'],
    [/^(Ligament|Cartilage)/, 'valve'],
    [/^Vein/, 'vein'],
    [/.*/, 'artery'],
  ],
  organs: [
    [/^Intestine/, 'intestine'],
    [/^Bronchi/, 'airway'],
    [/^Lung/, 'lung'],
    [/^Peritoneum/, 'peritoneum'],
    [/^Gland/, 'gland'],
    [/^Ductus/, 'duct'],
    [/^Mucosa/, 'mucosa'],
    [/^Muscles/, 'muscle'],
    [/^Cartilage/, 'airway'],
    [/.*/, 'organ'],
  ],
  insertions: [
    [/^Muscular_origin/, 'origin'],
    [/.*/, 'insertion'],
  ],
};

export function tissueFor(systemId, name, material) {
  for (const [pattern, tissue] of NAME_RULES[systemId]) if (pattern.test(name)) return tissue;
  for (const [pattern, tissue] of MATERIAL_RULES[systemId]) if (pattern.test(material)) return tissue;
  return 'tissue';
}
