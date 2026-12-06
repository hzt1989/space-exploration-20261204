// FARLIGHT — every tuning number, name and colour in one place.
// The sector is a fixed 1280x720 logical map; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One sol of mission time, in seconds of play. */
export const SOL_SECONDS = 25;

/** How many star systems the seeded sector holds. */
export const SYSTEM_COUNT = 12;

export const SHIP = {
  radius: 13,
  accel: 260,
  maxSpeed: 300,
  /** Exponential velocity damping per second: low enough that drift is visible. */
  damping: 0.10,
  thrustFuelPerSecond: 3.0,
  scanFuelCost: 2,
  invulnerableSeconds: 1.0,
};

export const FUEL = { max: 100, start: 100, lowWarn: 25 };
export const HULL = { max: 100, start: 100 };

export const RANGES = {
  scan: 300,
  survey: 95,
  dock: 85,
  /** Speed must be below this to survey or dock. */
  slowSpeed: 80,
  arrive: 70,
};

export const DAMAGE = {
  asteroid: 12,
  planetBump: 18,
  flare: 8,
  stormSurvey: 6,
};

export const SCORE = {
  scan: 5,
  survey: 10,
  relic: 50,
  beacon: 40,
  rescue: 25,
  victoryBase: 200,
};

/** Relic fragments needed before the voyage home counts as a win. */
export const RELICS_TO_WIN = 3;

export const PALETTE = {
  space: '#070a14',
  nebulaA: '#16213d',
  nebulaB: '#2b1a3d',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#3a4a6b',
  text: '#e8eefc',
  muted: '#93a1c0',
  accent: '#ffd166',
  fuel: '#4fc3f7',
  hull: '#7ee787',
  danger: '#ff6b6b',
  ship: '#dfe8ff',
  shipAccent: '#ffd166',
  beacon: '#ff9f43',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best chart score is kept between visits (this browser only). */
export const BEST_KEY = 'farlight.best';

/** Original system names for the seeded sector. */
export const SYSTEM_NAMES = [
  'Vela Reach', 'Kestrel Deep', 'Tarn Hollow', 'Ilyss Expanse',
  'Morvain Drift', 'Sable Marches', 'Ondine Shoals', 'Caelum Verge',
  'Rook Anchorage', 'Pellinor Wake', 'Solenne Fields', 'Varkas Rim',
  'Halcyon Gate', 'Nerys Crossing', 'Bramble Light', 'Ossian Fall',
];

/** Planet kinds: how each world looks and what it tends to hold. */
export const PLANET_KINDS = {
  rocky: { colours: ['#8d6e63', '#a1887f', '#6d4c41'], ring: false, label: 'rocky world' },
  ocean: { colours: ['#1565c0', '#1e88e5', '#0d47a1'], ring: false, label: 'ocean world' },
  desert: { colours: ['#d7a05b', '#c98f4e', '#e0b070'], ring: false, label: 'desert world' },
  ice: { colours: ['#b3e5fc', '#e1f5fe', '#81d4fa'], ring: false, label: 'ice world' },
  gas: { colours: ['#c9a86a', '#b98d4f', '#d9bc7f'], ring: true, label: 'gas giant' },
  lava: { colours: ['#bf360c', '#e64a19', '#ff7043'], ring: false, label: 'volcanic world' },
  storm: { colours: ['#7e57c2', '#9575cd', '#5e35b1'], ring: false, label: 'storm world' },
};

/** Flavour lines a scan can report, keyed by what the site holds. */
export const SCAN_LINES = {
  minerals: [
    'Seismic echo shows rich ore veins under the crust.',
    'Surface scans pick up exposed mineral seams.',
    'Spectrometer flags heavy metals in the regolith.',
  ],
  data: [
    'An old survey beacon is still broadcasting its archive.',
    'Orbital debris carries readable flight recorders.',
    'A probe cache drifts here, its memory intact.',
  ],
  relic: [
    'Something older than the charts is buried here. It hums.',
    'A fragment of the First Chart glints in the dark.',
    'The signal matches the old cartographers’ lost marker.',
  ],
  fuel: [
    'Subsurface ice, clean enough to crack for reaction mass.',
    'Frozen volatiles vent from the ridges — easy fuel.',
  ],
  hazard: [
    'Radiation spikes near the surface. Approach with care.',
    'Debris field is dense; hull plating will take hits.',
  ],
};
