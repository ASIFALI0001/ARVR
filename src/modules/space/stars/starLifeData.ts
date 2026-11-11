// Stages of a star's life (used by the 3D scene and the info panel).
export interface LifeStage {
  id: string;
  name: string;
  durationLabel: string; // for the info panel
  description: string;
  facts: string[];
}

export const LIFE_STAGES: LifeStage[] = [
  {
    id: 'nebula',
    name: 'Nebula',
    durationLabel: 'Millions of years',
    description:
      'A nebula is a giant cloud of gas (mostly hydrogen) and dust in space. Stars are born inside nebulae. Gravity slowly pulls the gas together until it gets hot and dense enough to start glowing.',
    facts: [
      'Made of about 75% hydrogen and 25% helium',
      'The Orion Nebula is visible to the naked eye',
      'Some nebulae glow, others are dark and block starlight',
      'A typical nebula is 10–100 light-years across',
    ],
  },
  {
    id: 'protostar',
    name: 'Protostar',
    durationLabel: '100,000 to 10 million years',
    description:
      'A protostar is what a star becomes before it starts fusing hydrogen. The cloud collapses under gravity, heats up, and glows red. When the core gets hot enough for nuclear fusion, a true star is born.',
    facts: [
      'Powered by gravity, not yet by nuclear fusion',
      'Surrounded by a disk of dust that may form planets',
      'Often shoots out jets of gas along its poles',
      'A protostar can take millions of years to ignite',
    ],
  },
  {
    id: 'main_sequence',
    name: 'Main Sequence Star',
    durationLabel: 'Billions of years (Sun: ~10 billion)',
    description:
      'A main sequence star fuses hydrogen into helium in its core. This is the longest, most stable stage of a star\'s life. Our Sun is a main sequence star right now, and will be for about 5 billion more years.',
    facts: [
      '90% of a star\'s life is spent in this stage',
      'The Sun fuses 600 million tons of hydrogen every second',
      'Hotter stars are blue, cooler stars are red',
      'Red dwarfs can live for trillions of years',
    ],
  },
  {
    id: 'red_giant',
    name: 'Red Giant',
    durationLabel: '~1 billion years',
    description:
      'When a Sun-like star runs out of hydrogen in its core, the core shrinks and heats up while the outer layers puff out and cool. The star becomes a huge, red giant — large enough to swallow the inner planets.',
    facts: [
      'Can be 100–1000× the size of the original star',
      'The surface is cooler (hence red), but the core is hotter',
      'Begins fusing helium into carbon and oxygen',
      'When the Sun becomes a red giant, it will engulf Mercury and Venus',
    ],
  },
  {
    id: 'planetary_nebula',
    name: 'Planetary Nebula',
    durationLabel: 'Tens of thousands of years',
    description:
      'A red giant sheds its outer layers into space, leaving a beautiful glowing shell around the hot, exposed core. (The name has nothing to do with planets — early astronomers thought the round shapes looked like planets.)',
    facts: [
      'Has nothing to do with planets despite the name',
      'Returns hydrogen and helium to space for new stars',
      'Often looks like rings, butterflies, or hourglasses',
      'The Ring Nebula (M57) is the most famous example',
    ],
  },
  {
    id: 'white_dwarf',
    name: 'White Dwarf',
    durationLabel: 'Billions of years (cools forever)',
    description:
      'After the planetary nebula fades, the exposed stellar core remains as a white dwarf — a hot, dense Earth-sized ball that no longer fuses anything. It slowly cools and fades over billions of years.',
    facts: [
      'About the size of Earth but as heavy as the Sun',
      'A teaspoon of white dwarf material weighs ~15 tons',
      'No longer does nuclear fusion',
      'Will eventually cool into a black dwarf (none exist yet)',
    ],
  },
  {
    id: 'supernova',
    name: 'Supernova',
    durationLabel: 'Seconds to months (visible)',
    description:
      'A star much more massive than the Sun ends its life in a colossal explosion called a supernova. The core collapses in seconds, and the outer layers are blasted into space — briefly outshining an entire galaxy.',
    facts: [
      'Can outshine an entire galaxy of 100 billion stars',
      'Creates most of the heavy elements (gold, uranium, etc.)',
      'Last one seen in our galaxy was in 1604',
      'The Crab Nebula is the remnant of a 1054 supernova',
    ],
  },
  {
    id: 'neutron_star',
    name: 'Neutron Star / Black Hole',
    durationLabel: 'Black hole: forever',
    description:
      'After a supernova, the collapsed core becomes either a neutron star (an ultra-dense ball of neutrons) or, if the original star was massive enough, a black hole whose gravity is so strong that not even light can escape.',
    facts: [
      'A neutron star is ~20 km wide but as heavy as the Sun',
      'A sugar cube of neutron star material weighs ~1 billion tons',
      'Some neutron stars spin hundreds of times per second (pulsars)',
      'A black hole is the densest object in the universe',
    ],
  },
];
