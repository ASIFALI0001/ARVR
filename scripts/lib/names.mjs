// Turns raw Z-Anatomy object names into readable English labels.
//   "Parietal_bone.r_Generated_Mesh_From_X3D.642"  → "Parietal bone (right)"
//   "Small_intestine_grp1.1973"                     → "Small intestine"
//   "Zonular_fibres-l_grp1.003"                     → "Zonular fibres (left)"
//   "Atlas-Labels_Cone.049"                         → "Atlas"
//   "LAcrimal_bone.l_Generated_Mesh_From_X3D.646"   → "Lacrimal bone (left)"
//   "T8_Cone.015"                                   → "8th thoracic vertebra (T8)"
// Returns '' when nothing readable is left ("Sphere_Sphere.079", "???_BezierCurve.333").

// The OBJ object name is "<name>_<Blender mesh name>"; these are the mesh-name parts.
const MESH_SUFFIX =
  /_(Generated_Mesh_From_X3D|Anatomy_of_the_Inner_Ear|Sketchfab|BezierCurve|NurbsPath|NurbsCurve|Plane|grp\d*|Cube|Sphere|Cone|Cylinder|Circle|Torus|Icosphere|Mesh)([._].*)?$/;

const GENERIC = /^(sphere|cube|plane|cone|cylinder|circle|torus|mesh|object)$/i;

// Typos and odd spellings in the source names.
const FIXES = [
  [/\buscle\b/g, 'muscle'],
  [/\biternal\b/g, 'internal'],
  [/\bpolicis\b/g, 'pollicis'],
  [/\s*\(\/\/.*?\)/g, ''], // "(//Posterior '')"
  [/['*]+/g, ''],
  [/\b2d\b/g, '2nd'],
  [/\b3d\b/g, '3rd'],
  [/ of fo$/, ' of foot'], // truncated in the source
  [/^\d{2}-/, ''], // FDI tooth numbers: "11-Upper medial incisor"
  [/^Left parietal bone$/, 'Parietal bone (left)'],
];

const SPINE = { C: 'cervical', T: 'thoracic', L: 'lumbar' };
const ordinal = (n) =>
  n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function cleanPartName(raw) {
  let name = raw.trim().replace(MESH_SUFFIX, '');
  name = name.replace(/-Labels?(\.\d+)?$/, ''); // "Atlas-Labels" (Z-Anatomy label helpers)
  name = name.replace(/(\.\d{3})+$/, ''); // Blender duplicate suffixes ".001"

  let side = '';
  const sideMatch = name.match(/[._-]([lr])$/i);
  if (sideMatch) {
    side = sideMatch[1].toLowerCase() === 'l' ? ' (left)' : ' (right)';
    name = name.slice(0, -2);
  } else {
    name = name.replace(/\.[a-z]$/i, ''); // stray one-letter tags like ".f"
  }

  name = name.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  name = name.replace(/\b([A-Z])([A-Z])(?=[a-z])/g, (_, a, b) => a + b.toLowerCase()); // "LAcrimal"
  for (const [pattern, replacement] of FIXES) name = name.replace(pattern, replacement);
  name = name.trim();
  const vertebra = name.match(/^([CTL])(\d{1,2})$/);
  if (vertebra) name = `${ordinal(Number(vertebra[2]))} ${SPINE[vertebra[1]]} vertebra (${name})`;
  if (!/[a-z]/i.test(name) || GENERIC.test(name)) return '';
  if (/ \((left|right)\)$/.test(name)) side = ''; // already has a side
  return name.charAt(0).toUpperCase() + name.slice(1) + side;
}

/** Key used to match the same structure across files. */
export function partKey(raw) {
  return cleanPartName(raw).toLowerCase();
}
