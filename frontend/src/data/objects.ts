export type ObjectArchetype =
  | "BRITTLE_SOLID"
  | "METALLIC_RESONATOR"
  | "FLUID_WATER"
  | "FIRE_PLASMA"
  | "WOOD_ORGANIC"
  | "GRANULAR_TERRAIN"
  | "MECHANICAL_ROTOR"
  | "ELASTIC_SOFT"
  | "ATMOSPHERIC_GAS"
  | "SCI_FI"
  | "FABRIC_MEMBRANE"
  | "URBAN";

export interface ObjectAction {
  id: string;
  label: string;
  driver: string;
  intensity: number;
  durationMs: number;
  tint: string;
  frequencyHz: number;
}

export interface ObjectCategory {
  id: string;
  name: string;
  archetype: ObjectArchetype;
}

export interface ObjectProfile {
  id: string;
  name: string;
  category: string;
  archetype: ObjectArchetype;
  description: string;
  color: string;
  geometry: string;
  roughness: number;
  metallicness: number;
  scale: number;
  emissive: number;
  density: number;
  fractureCount: number;
  baseFreqs: [number, number, number];
  decayTime: number;
  noiseMix: number;
  tags: string[];
  actions: ObjectAction[];
}

export const OBJECT_CATEGORIES: ObjectCategory[] = [
  { id: "glass-ceramics", name: "Glass & Ceramics", archetype: "BRITTLE_SOLID" },
  { id: "metals-blades", name: "Metals & Blades", archetype: "METALLIC_RESONATOR" },
  { id: "water-oceans", name: "Water & Oceans", archetype: "FLUID_WATER" },
  { id: "fire-energy", name: "Fire & Energy", archetype: "FIRE_PLASMA" },
  { id: "wood-forest", name: "Wood & Forest", archetype: "WOOD_ORGANIC" },
  { id: "earth-weather", name: "Earth & Weather", archetype: "GRANULAR_TERRAIN" },
  { id: "machines-vehicles", name: "Machines & Vehicles", archetype: "MECHANICAL_ROTOR" },
  { id: "everyday-elastic", name: "Everyday & Elastic", archetype: "ELASTIC_SOFT" },
  { id: "sci-fi-space", name: "Sci-Fi & Space", archetype: "SCI_FI" },
  { id: "architecture-urban", name: "Architecture & Urban", archetype: "URBAN" },
];

type Seed = {
  name: string;
  description: string;
  color: string;
  geometry: string;
  density: number;
  baseFreqs: [number, number, number];
  decayTime: number;
  noiseMix: number;
  tags: string[];
};
type ActionSeed = {
  key: string;
  label: string;
  driver: string;
  intensity: number;
  durationMs: number;
  tint: string;
  frequencyHz: number;
};
type CategorySeed = { category: ObjectCategory; objects: Seed[]; actions: ActionSeed[] };

const CATALOG_SEEDS: CategorySeed[] = [
  {
    category: OBJECT_CATEGORIES[0],
    objects: [
      { name: "Crystal Goblet", description: "A thin-walled goblet with a bright, singing rim.", color: "#9fe8ff", geometry: "faceted cup with slender stem", density: 0.72, baseFreqs: [880, 1320, 1760], decayTime: 2.4, noiseMix: 0.16, tags: ["crystal", "ring", "delicate"] },
      { name: "Porcelain Teacup", description: "Glazed porcelain with a hollow, delicate body.", color: "#f3dfc2", geometry: "rounded cup with loop handle", density: 0.84, baseFreqs: [640, 980, 1430], decayTime: 1.25, noiseMix: 0.24, tags: ["porcelain", "hollow", "glazed"] },
      { name: "Wine Bottle", description: "A resonant bottle whose neck whistles as liquid moves.", color: "#537b5b", geometry: "long-necked cylinder with broad shoulder", density: 0.78, baseFreqs: [420, 690, 1110], decayTime: 1.9, noiseMix: 0.18, tags: ["bottle", "glass", "hollow"] },
      { name: "Stained Glass Pane", description: "A colorful leaded pane that trembles in its frame.", color: "#e565a4", geometry: "thin rectangular panel divided by lattice", density: 0.66, baseFreqs: [510, 870, 1280], decayTime: 1.1, noiseMix: 0.3, tags: ["pane", "mosaic", "vibrating"] },
      { name: "Ceramic Tile", description: "A fired square tile with a crisp, compact tap.", color: "#df775c", geometry: "flat square slab with beveled edges", density: 0.91, baseFreqs: [720, 1050, 1590], decayTime: 0.72, noiseMix: 0.28, tags: ["tile", "fired", "hard"] },
      { name: "Glass Marble", description: "A smooth solid sphere that clicks and rolls cleanly.", color: "#62c8c4", geometry: "small polished sphere", density: 0.88, baseFreqs: [1120, 1640, 2200], decayTime: 0.9, noiseMix: 0.12, tags: ["sphere", "rolling", "smooth"] },
      { name: "Porcelain Vase", description: "A hollow vase with a broad belly and narrow mouth.", color: "#e8b6c8", geometry: "bulbous vessel with narrow neck", density: 0.86, baseFreqs: [390, 620, 970], decayTime: 1.55, noiseMix: 0.22, tags: ["vessel", "hollow", "ornate"] },
      { name: "Laboratory Flask", description: "A clear flask with a sharp neck resonance.", color: "#b8f0df", geometry: "conical body with narrow glass neck", density: 0.74, baseFreqs: [570, 920, 1460], decayTime: 1.65, noiseMix: 0.17, tags: ["flask", "clear", "scientific"] },
      { name: "Glass Chime", description: "A suspended glass tube with a pure, lingering tone.", color: "#b3ddff", geometry: "long hollow tube suspended at center", density: 0.59, baseFreqs: [1040, 1580, 2120], decayTime: 3.1, noiseMix: 0.1, tags: ["chime", "suspended", "pure"] },
      { name: "Terracotta Pot", description: "An unglazed clay pot with a dry, earthy knock.", color: "#c46d45", geometry: "wide tapered pot with thick lip", density: 0.95, baseFreqs: [330, 540, 830], decayTime: 0.82, noiseMix: 0.36, tags: ["clay", "earthy", "unglazed"] },
    ],
    actions: [
      { key: "shatter", label: "Brittle Shatter", driver: "impact burst scatters sharp glass fragments", intensity: 0.82, durationMs: 780, tint: "#b9f4ff", frequencyHz: 1850 },
      { key: "rim", label: "Rim Resonance", driver: "circular rim vibration blooms into a clear ringing tone", intensity: 0.48, durationMs: 1800, tint: "#88ddff", frequencyHz: 1240 },
      { key: "clink", label: "Delicate Clink", driver: "small hard tap produces a bright brittle clink", intensity: 0.3, durationMs: 620, tint: "#d5faff", frequencyHz: 2200 },
      { key: "pour", label: "Glass Pour", driver: "liquid stream glugs and splashes inside hollow glass", intensity: 0.56, durationMs: 1450, tint: "#74d5e8", frequencyHz: 760 },
      { key: "crack", label: "Stress Crack", driver: "hairline fracture snaps across a stressed ceramic shell", intensity: 0.68, durationMs: 920, tint: "#ffb99d", frequencyHz: 1480 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[1],
    objects: [
      { name: "Anvil", description: "A massive iron block with a long, forceful ring.", color: "#69737b", geometry: "heavy horned block on stout base", density: 1.0, baseFreqs: [180, 430, 810], decayTime: 2.2, noiseMix: 0.12, tags: ["iron", "heavy", "ringing"] },
      { name: "Katana", description: "A curved tempered blade with a keen metallic singing edge.", color: "#c7d2dc", geometry: "curved narrow blade with wrapped grip", density: 0.82, baseFreqs: [520, 1040, 1870], decayTime: 1.8, noiseMix: 0.13, tags: ["blade", "tempered", "sharp"] },
      { name: "Copper Bell", description: "A warm copper bell with a layered toll.", color: "#c77b4a", geometry: "flared bell with rounded crown", density: 0.76, baseFreqs: [490, 735, 1100], decayTime: 3.2, noiseMix: 0.08, tags: ["bell", "copper", "toll"] },
      { name: "Steel Chain", description: "Interlocking steel links create a dense rattling cascade.", color: "#8d9ca8", geometry: "looped chain of oval interlocking links", density: 0.9, baseFreqs: [260, 710, 1460], decayTime: 1.1, noiseMix: 0.42, tags: ["chain", "links", "rattle"] },
      { name: "Wrench", description: "A forged wrench with a blunt handle and open jaw.", color: "#778895", geometry: "long handled tool with open crescent jaw", density: 0.88, baseFreqs: [340, 690, 1220], decayTime: 1.0, noiseMix: 0.2, tags: ["tool", "forged", "steel"] },
      { name: "Samurai Tsuba", description: "An ornate iron guard with a compact resonant ring.", color: "#544a43", geometry: "round pierced hand guard with raised relief", density: 0.94, baseFreqs: [610, 970, 1510], decayTime: 1.45, noiseMix: 0.15, tags: ["guard", "ornate", "iron"] },
      { name: "Horseshoe", description: "A curved steel shoe that clatters with a hollow snap.", color: "#626b71", geometry: "U-shaped forged arc with nail holes", density: 0.86, baseFreqs: [390, 780, 1290], decayTime: 1.2, noiseMix: 0.22, tags: ["steel", "curved", "clatter"] },
      { name: "Brass Trumpet", description: "A coiled brass horn with bright, projecting resonance.", color: "#d1a33d", geometry: "coiled tube ending in broad bell", density: 0.7, baseFreqs: [310, 620, 1240], decayTime: 2.0, noiseMix: 0.1, tags: ["brass", "horn", "wind"] },
      { name: "Steel Drum", description: "A tuned steel basin whose hammered tongues sing.", color: "#91a5b0", geometry: "shallow convex bowl with tuned surface zones", density: 0.73, baseFreqs: [220, 440, 880], decayTime: 2.7, noiseMix: 0.09, tags: ["tuned", "bowl", "musical"] },
      { name: "Rusty Gear", description: "A worn iron gear with gritty teeth and uneven spin.", color: "#9b6246", geometry: "thick toothed wheel with central hub", density: 0.96, baseFreqs: [150, 360, 690], decayTime: 0.95, noiseMix: 0.34, tags: ["gear", "rust", "toothed"] },
    ],
    actions: [
      { key: "rain", label: "Metal Rain", driver: "rapid metallic impacts cascade across a resonant surface", intensity: 0.7, durationMs: 1350, tint: "#b8d4e8", frequencyHz: 1120 },
      { key: "hail", label: "Steel Hail", driver: "dense hard strikes pepper metal with ringing collisions", intensity: 0.76, durationMs: 1100, tint: "#d2e4ed", frequencyHz: 1540 },
      { key: "rattle", label: "Link Rattle", driver: "loose metal pieces chatter and settle in a rattling burst", intensity: 0.52, durationMs: 980, tint: "#aebbc4", frequencyHz: 820 },
      { key: "strike", label: "Forged Strike", driver: "single hammer blow drives a sharp metallic resonance", intensity: 0.86, durationMs: 1600, tint: "#ffd28b", frequencyHz: 680 },
      { key: "thunder", label: "Anvil Thunder", driver: "deep metal impact rolls outward as a resonant boom", intensity: 0.93, durationMs: 2200, tint: "#8294aa", frequencyHz: 240 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[2],
    objects: [
      { name: "Ocean Wave", description: "A rolling blue swell that folds into a foamy break.", color: "#168bb5", geometry: "curved cresting wave with foam edge", density: 0.45, baseFreqs: [90, 210, 460], decayTime: 2.6, noiseMix: 0.58, tags: ["surf", "foam", "rolling"] },
      { name: "Tidal Pool", description: "A shallow rock pool with small reflective ripples.", color: "#45b8b1", geometry: "shallow irregular basin with rippling surface", density: 0.38, baseFreqs: [180, 360, 690], decayTime: 1.8, noiseMix: 0.36, tags: ["pool", "ripple", "reflective"] },
      { name: "Waterfall", description: "A falling sheet of water breaking into a misty plunge.", color: "#b5eef2", geometry: "vertical cascade over stepped rock lip", density: 0.52, baseFreqs: [120, 280, 570], decayTime: 2.0, noiseMix: 0.72, tags: ["cascade", "mist", "roar"] },
      { name: "Coral Reef", description: "A porous reef mass surrounded by soft underwater movement.", color: "#f17f72", geometry: "branching porous coral mound", density: 0.61, baseFreqs: [240, 490, 880], decayTime: 1.1, noiseMix: 0.4, tags: ["coral", "porous", "underwater"] },
      { name: "Iceberg", description: "A submerged blue-white mass that groans and cracks.", color: "#bdeaff", geometry: "jagged floating block with submerged keel", density: 0.8, baseFreqs: [70, 190, 420], decayTime: 3.0, noiseMix: 0.3, tags: ["ice", "submerged", "glacial"] },
      { name: "Rain Puddle", description: "A thin puddle animated by scattered raindrop rings.", color: "#7aa5d0", geometry: "shallow reflective puddle with circular ripples", density: 0.31, baseFreqs: [320, 610, 1040], decayTime: 0.9, noiseMix: 0.55, tags: ["rain", "puddle", "rings"] },
      { name: "Whirlpool", description: "A spiraling vortex that draws surface water inward.", color: "#245b91", geometry: "nested spiral funnel with depressed center", density: 0.49, baseFreqs: [85, 180, 390], decayTime: 2.3, noiseMix: 0.64, tags: ["vortex", "spiral", "current"] },
      { name: "Kelp Forest", description: "Flexible underwater fronds sway through a moving current.", color: "#427e56", geometry: "cluster of long ribbon fronds rooted below", density: 0.35, baseFreqs: [140, 310, 620], decayTime: 1.7, noiseMix: 0.47, tags: ["kelp", "sway", "current"] },
      { name: "Fountain Jet", description: "A narrow jet arcs upward and splashes back into a basin.", color: "#8ce5ee", geometry: "arched stream above circular basin", density: 0.42, baseFreqs: [260, 520, 980], decayTime: 1.35, noiseMix: 0.5, tags: ["jet", "splash", "basin"] },
      { name: "Deep-Sea Vent", description: "A mineral vent releases a low, turbulent plume.", color: "#784b79", geometry: "craggy chimney with rising cloudy plume", density: 0.67, baseFreqs: [55, 145, 330], decayTime: 2.5, noiseMix: 0.69, tags: ["vent", "abyss", "plume"] },
    ],
    actions: [
      { key: "tide", label: "Tidal Draw", driver: "slow water mass pulls back then rolls in with a broad swell", intensity: 0.6, durationMs: 2400, tint: "#4bbed0", frequencyHz: 180 },
      { key: "storm", label: "Ocean Storm", driver: "wind-driven surf churns with layered spray and low roar", intensity: 0.9, durationMs: 2200, tint: "#386fba", frequencyHz: 260 },
      { key: "submerge", label: "Submerge", driver: "sound sinks underwater into a muffled pressure wash", intensity: 0.48, durationMs: 1700, tint: "#235c9e", frequencyHz: 120 },
      { key: "splash", label: "Surface Splash", driver: "water impact throws droplets and ripples outward", intensity: 0.66, durationMs: 920, tint: "#a4f4f1", frequencyHz: 740 },
      { key: "surge", label: "Current Surge", driver: "a fast current surges past with swirling turbulence", intensity: 0.74, durationMs: 1550, tint: "#22a6c5", frequencyHz: 390 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[3],
    objects: [
      { name: "Campfire", description: "A low bed of glowing logs with lively licking flames.", color: "#ff7738", geometry: "triangular pile of logs with rising flame tongues", density: 0.3, baseFreqs: [95, 260, 540], decayTime: 1.25, noiseMix: 0.78, tags: ["flame", "logs", "warm"] },
      { name: "Lightning Arc", description: "A branching electrical discharge flashes across the air.", color: "#b5caff", geometry: "forked zigzag plasma bolt", density: 0.18, baseFreqs: [180, 520, 1420], decayTime: 0.72, noiseMix: 0.61, tags: ["electric", "arc", "flash"] },
      { name: "Lava Flow", description: "A viscous molten stream carries glowing crust fragments.", color: "#ff4b18", geometry: "branching molten ribbon with cracked crust", density: 0.95, baseFreqs: [48, 125, 310], decayTime: 2.0, noiseMix: 0.52, tags: ["molten", "glow", "viscous"] },
      { name: "Candle", description: "A small steady flame flickers above a wax taper.", color: "#ffc75c", geometry: "slender wax column with teardrop flame", density: 0.26, baseFreqs: [280, 590, 1120], decayTime: 0.65, noiseMix: 0.34, tags: ["wick", "flicker", "wax"] },
      { name: "Plasma Orb", description: "A contained sphere of luminous, restless plasma.", color: "#c64dff", geometry: "glowing sphere wrapped in branching filaments", density: 0.2, baseFreqs: [220, 690, 1540], decayTime: 1.4, noiseMix: 0.57, tags: ["plasma", "orb", "electric"] },
      { name: "Rocket Exhaust", description: "A focused exhaust plume with a hot turbulent tail.", color: "#ffb33e", geometry: "tapered conical jet with turbulent fringe", density: 0.24, baseFreqs: [70, 190, 480], decayTime: 0.95, noiseMix: 0.86, tags: ["jet", "thrust", "exhaust"] },
      { name: "Ember Cluster", description: "A cloud of drifting embers trails faint sparks.", color: "#ff6132", geometry: "scattered glowing cinders with particle trails", density: 0.16, baseFreqs: [350, 720, 1380], decayTime: 1.1, noiseMix: 0.66, tags: ["ember", "spark", "drifting"] },
      { name: "Gas Burner", description: "A ring of blue gas jets burns with a tight hiss.", color: "#59aaff", geometry: "circular burner ring with short blue jets", density: 0.22, baseFreqs: [410, 850, 1640], decayTime: 0.8, noiseMix: 0.73, tags: ["gas", "blue flame", "hiss"] },
      { name: "Solar Flare", description: "A luminous plasma loop erupts from a stellar surface.", color: "#ff6a36", geometry: "arched corona loop erupting above a sphere", density: 0.12, baseFreqs: [35, 110, 290], decayTime: 2.8, noiseMix: 0.6, tags: ["solar", "corona", "eruption"] },
      { name: "Firework Comet", description: "A bright comet streaks upward before fragmenting.", color: "#ffd65c", geometry: "ascending spark trail with bright leading star", density: 0.14, baseFreqs: [130, 440, 1260], decayTime: 1.5, noiseMix: 0.81, tags: ["comet", "spark", "burst"] },
    ],
    actions: [
      { key: "crackle", label: "Flame Crackle", driver: "dry fuel pops and snaps within a lively flame bed", intensity: 0.56, durationMs: 1250, tint: "#ff9a36", frequencyHz: 1840 },
      { key: "gust", label: "Hot Gust", driver: "a sudden gust bends flame and drives a rushing roar", intensity: 0.8, durationMs: 1300, tint: "#ff7133", frequencyHz: 440 },
      { key: "extinguish", label: "Extinguish", driver: "flame collapses with a brief hiss and fading glow", intensity: 0.5, durationMs: 980, tint: "#8db5db", frequencyHz: 960 },
      { key: "fuel", label: "Fuel Flare", driver: "fresh fuel catches and blooms into a forceful flare", intensity: 0.88, durationMs: 1750, tint: "#ffca4f", frequencyHz: 620 },
      { key: "ember", label: "Ember Drift", driver: "hot cinders lift and drift with tiny sparkling snaps", intensity: 0.38, durationMs: 1900, tint: "#ff542c", frequencyHz: 1480 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[4],
    objects: [
      { name: "Oak Log", description: "A dense cut log with a dry, low wooden knock.", color: "#805331", geometry: "rough cylindrical trunk segment with cut ends", density: 0.78, baseFreqs: [170, 360, 690], decayTime: 0.82, noiseMix: 0.28, tags: ["oak", "log", "dry"] },
      { name: "Pinecone", description: "A layered cone that rattles lightly when shaken.", color: "#9b6941", geometry: "tapered cone built from overlapping scales", density: 0.42, baseFreqs: [620, 1140, 1980], decayTime: 0.55, noiseMix: 0.39, tags: ["cone", "scales", "rattle"] },
      { name: "Bamboo Stalk", description: "A hollow segmented stalk with a bright woody resonance.", color: "#a3b967", geometry: "hollow segmented pole with visible nodes", density: 0.48, baseFreqs: [290, 580, 1160], decayTime: 1.05, noiseMix: 0.2, tags: ["bamboo", "hollow", "segment"] },
      { name: "Hollow Stump", description: "A weathered stump whose cavity gives a woody boom.", color: "#74513e", geometry: "wide cut stump with dark central hollow", density: 0.71, baseFreqs: [110, 240, 480], decayTime: 1.3, noiseMix: 0.34, tags: ["stump", "hollow", "weathered"] },
      { name: "Acoustic Guitar", description: "A spruce soundboard and resonant hollow wooden body.", color: "#d59648", geometry: "waisted hollow body with neck and strings", density: 0.55, baseFreqs: [196, 392, 784], decayTime: 2.1, noiseMix: 0.12, tags: ["instrument", "strings", "resonant"] },
      { name: "Driftwood", description: "A salt-worn branch with a dry, irregular grain.", color: "#b69c7c", geometry: "twisted bleached branch with knots", density: 0.46, baseFreqs: [230, 470, 910], decayTime: 0.75, noiseMix: 0.32, tags: ["drift", "bleached", "grain"] },
      { name: "Redwood Trunk", description: "A towering trunk with deep bark ridges and weight.", color: "#9a4938", geometry: "tall tapered trunk with deeply ridged bark", density: 0.88, baseFreqs: [82, 180, 370], decayTime: 1.7, noiseMix: 0.25, tags: ["redwood", "bark", "towering"] },
      { name: "Birch Bark", description: "A curling white bark sheet with papery woody rustle.", color: "#e2d9c7", geometry: "thin curling bark sheet with dark markings", density: 0.3, baseFreqs: [420, 830, 1520], decayTime: 0.6, noiseMix: 0.58, tags: ["birch", "papery", "curling"] },
      { name: "Branch Bundle", description: "A bundle of dry branches that crack and scrape together.", color: "#775a3e", geometry: "interlocked bundle of crooked narrow sticks", density: 0.51, baseFreqs: [260, 540, 970], decayTime: 0.68, noiseMix: 0.45, tags: ["twigs", "bundle", "scrape"] },
      { name: "Wooden Flute", description: "A carved wooden tube with mellow breath-driven tones.", color: "#bc8b50", geometry: "slender bored tube with finger holes", density: 0.4, baseFreqs: [440, 880, 1320], decayTime: 1.6, noiseMix: 0.18, tags: ["flute", "bore", "mellow"] },
    ],
    actions: [
      { key: "creak", label: "Timber Creak", driver: "wood fibers strain and groan under bending load", intensity: 0.54, durationMs: 1500, tint: "#a9794e", frequencyHz: 330 },
      { key: "snap", label: "Branch Snap", driver: "a dry branch breaks with a sharp woody crack", intensity: 0.78, durationMs: 620, tint: "#d29a60", frequencyHz: 1280 },
      { key: "rustle", label: "Canopy Rustle", driver: "leaves and bark flutter in a soft forest rustle", intensity: 0.42, durationMs: 1750, tint: "#73a35e", frequencyHz: 940 },
      { key: "hollow", label: "Hollow Knock", driver: "a wooden cavity answers with a warm resonant knock", intensity: 0.46, durationMs: 1050, tint: "#c58c58", frequencyHz: 520 },
      { key: "split", label: "Grain Split", driver: "a wedge follows the grain with a tearing timber split", intensity: 0.72, durationMs: 1150, tint: "#9b613c", frequencyHz: 760 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[5],
    objects: [
      { name: "Sand Dune", description: "A wind-shaped dune with fine granular cascading slopes.", color: "#d9b56c", geometry: "crescent dune with rippled windward face", density: 0.54, baseFreqs: [90, 210, 430], decayTime: 1.1, noiseMix: 0.65, tags: ["sand", "wind", "granular"] },
      { name: "Granite Boulder", description: "A dense speckled boulder with a hard stone impact.", color: "#858b8e", geometry: "angular rounded rock with crystalline flecks", density: 0.98, baseFreqs: [130, 290, 610], decayTime: 0.72, noiseMix: 0.2, tags: ["granite", "heavy", "angular"] },
      { name: "Mudslide", description: "A viscous earth flow carrying stones and debris.", color: "#76543c", geometry: "slumped tongue of soil with embedded rocks", density: 0.83, baseFreqs: [48, 125, 280], decayTime: 1.5, noiseMix: 0.76, tags: ["mud", "slide", "debris"] },
      { name: "Volcanic Ash Cloud", description: "A turbulent plume of fine dark ash spreading outward.", color: "#66616b", geometry: "billowing particulate cloud with ragged edges", density: 0.3, baseFreqs: [55, 160, 390], decayTime: 2.2, noiseMix: 0.84, tags: ["ash", "cloud", "volcanic"] },
      { name: "Thunderhead", description: "A towering storm cloud charged with distant thunder.", color: "#505c78", geometry: "stacked cumulonimbus mass with dark underside", density: 0.22, baseFreqs: [42, 95, 240], decayTime: 2.7, noiseMix: 0.79, tags: ["storm", "cloud", "thunder"] },
      { name: "Pebble Beach", description: "Smooth stones tumble and scrape along a wet shore.", color: "#8f9996", geometry: "bed of rounded multicolored pebbles", density: 0.69, baseFreqs: [310, 620, 1180], decayTime: 0.88, noiseMix: 0.48, tags: ["pebbles", "shore", "rolling"] },
      { name: "Glacier Crevasse", description: "A deep blue ice fissure that groans under pressure.", color: "#8bd3ed", geometry: "long jagged fissure through layered ice", density: 0.87, baseFreqs: [38, 120, 310], decayTime: 2.5, noiseMix: 0.3, tags: ["glacier", "fissure", "pressure"] },
      { name: "Dust Devil", description: "A narrow spinning column lifts sand and leaves.", color: "#bc9b70", geometry: "twisting funnel of dust and scattered grit", density: 0.2, baseFreqs: [75, 230, 510], decayTime: 1.4, noiseMix: 0.75, tags: ["vortex", "dust", "wind"] },
      { name: "Quake Fault", description: "A fractured fault plane shifts with a deep ground rumble.", color: "#8e5148", geometry: "offset rocky strata split by jagged fault", density: 1.0, baseFreqs: [28, 82, 210], decayTime: 2.4, noiseMix: 0.43, tags: ["fault", "quake", "strata"] },
      { name: "Hailstone", description: "A compact ice pellet that strikes with a hard bright tick.", color: "#c7e6f2", geometry: "irregular translucent ice sphere", density: 0.76, baseFreqs: [680, 1220, 1960], decayTime: 0.58, noiseMix: 0.25, tags: ["ice", "impact", "weather"] },
    ],
    actions: [
      { key: "avalanche", label: "Granular Avalanche", driver: "loose earth and stones rush downslope in a rolling cascade", intensity: 0.9, durationMs: 2100, tint: "#c69c65", frequencyHz: 190 },
      { key: "gale", label: "Weathering Gale", driver: "wind scours terrain with gritty, rising turbulence", intensity: 0.72, durationMs: 1800, tint: "#9cabb4", frequencyHz: 470 },
      { key: "rumble", label: "Ground Rumble", driver: "deep seismic vibration travels through dense rock layers", intensity: 0.84, durationMs: 1850, tint: "#887276", frequencyHz: 72 },
      { key: "hail", label: "Hailfall", driver: "hard ice pellets pepper ground in scattered impacts", intensity: 0.68, durationMs: 1200, tint: "#d5f1ff", frequencyHz: 1450 },
      { key: "erode", label: "Erosion Wash", driver: "wind and grit scrape away the surface in a fine hiss", intensity: 0.48, durationMs: 2000, tint: "#bca77f", frequencyHz: 820 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[6],
    objects: [
      { name: "Steam Turbine", description: "A high-speed turbine rotor drives a smooth mechanical whine.", color: "#8298a7", geometry: "radial bladed rotor inside cylindrical casing", density: 0.92, baseFreqs: [240, 720, 1440], decayTime: 1.0, noiseMix: 0.3, tags: ["turbine", "rotor", "steam"] },
      { name: "Diesel Engine", description: "A heavy engine block pulses with uneven combustion rhythm.", color: "#565f64", geometry: "block engine with pistons, pipes, and flywheel", density: 0.97, baseFreqs: [48, 120, 360], decayTime: 0.8, noiseMix: 0.55, tags: ["engine", "combustion", "heavy"] },
      { name: "Bicycle Wheel", description: "A spoked wheel spins freely with a light hub buzz.", color: "#596a78", geometry: "thin rim with radial spokes and central hub", density: 0.62, baseFreqs: [210, 630, 1260], decayTime: 0.9, noiseMix: 0.25, tags: ["wheel", "spokes", "spin"] },
      { name: "Clockwork Gearbox", description: "A compact gear train ticks through precise interlocking motion.", color: "#b18a4c", geometry: "nested toothed wheels in an open housing", density: 0.85, baseFreqs: [330, 660, 1320], decayTime: 1.25, noiseMix: 0.21, tags: ["clockwork", "gears", "precision"] },
      { name: "Helicopter Rotor", description: "Long rotor blades chop air above a vibrating mast.", color: "#586a53", geometry: "four long blades around elevated spinning mast", density: 0.74, baseFreqs: [55, 110, 330], decayTime: 1.4, noiseMix: 0.63, tags: ["rotor", "air", "chop"] },
      { name: "Electric Drill", description: "A handheld motor accelerates into a sharp high-speed whirr.", color: "#e1b839", geometry: "corded hand drill with chuck and grip", density: 0.7, baseFreqs: [180, 540, 1620], decayTime: 0.68, noiseMix: 0.38, tags: ["motor", "tool", "whirr"] },
      { name: "Train Bogie", description: "A rail bogie rolls with heavy wheel and suspension clatter.", color: "#52616b", geometry: "paired steel wheels, axle, and suspension frame", density: 0.98, baseFreqs: [38, 145, 410], decayTime: 1.3, noiseMix: 0.48, tags: ["rail", "wheels", "rolling"] },
      { name: "Propeller", description: "A three-blade propeller cuts air in a pulsing cycle.", color: "#aab5bd", geometry: "three tapered blades around central spinner", density: 0.72, baseFreqs: [95, 285, 855], decayTime: 0.75, noiseMix: 0.59, tags: ["blade", "airflow", "rotation"] },
      { name: "Hydraulic Piston", description: "A pressure-driven piston extends with a controlled metallic groan.", color: "#707d84", geometry: "telescoping cylinder with polished piston rod", density: 0.93, baseFreqs: [75, 210, 510], decayTime: 1.05, noiseMix: 0.34, tags: ["hydraulic", "pressure", "linear"] },
      { name: "Jet Engine Fan", description: "A dense fan stage spins inside a powerful intake duct.", color: "#8a9da9", geometry: "concentric fan blades in a circular intake", density: 0.9, baseFreqs: [160, 480, 1440], decayTime: 1.6, noiseMix: 0.7, tags: ["jet", "fan", "intake"] },
    ],
    actions: [
      { key: "startup", label: "Engine Startup", driver: "motor catches, accelerates, and settles into a driven cycle", intensity: 0.76, durationMs: 1800, tint: "#f1bc4d", frequencyHz: 520 },
      { key: "idle", label: "Mechanical Idle", driver: "rotating mechanism pulses steadily with subtle vibration", intensity: 0.42, durationMs: 2200, tint: "#94a8b6", frequencyHz: 180 },
      { key: "grind", label: "Gear Grind", driver: "loaded teeth grind and chatter under mechanical strain", intensity: 0.72, durationMs: 1250, tint: "#c17a59", frequencyHz: 940 },
      { key: "rev", label: "Rotor Rev", driver: "rotor speed rises into a bright accelerating whine", intensity: 0.85, durationMs: 1650, tint: "#83d5e7", frequencyHz: 1320 },
      { key: "shutdown", label: "Power Down", driver: "drive cuts out and the mechanism spins down with falling pitch", intensity: 0.58, durationMs: 1950, tint: "#7c8992", frequencyHz: 390 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[7],
    objects: [
      { name: "Rubber Ball", description: "A resilient sphere stores impact and rebounds cleanly.", color: "#ee5b54", geometry: "smooth elastic sphere", density: 0.42, baseFreqs: [180, 360, 720], decayTime: 0.62, noiseMix: 0.22, tags: ["bounce", "rubber", "resilient"] },
      { name: "Latex Balloon", description: "A thin stretched balloon squeaks and wobbles under tension.", color: "#ef83b5", geometry: "inflated teardrop membrane with tied neck", density: 0.16, baseFreqs: [240, 510, 1020], decayTime: 0.48, noiseMix: 0.36, tags: ["latex", "membrane", "inflated"] },
      { name: "Memory Foam", description: "A soft porous block slowly recovers after compression.", color: "#b9a1d2", geometry: "rounded porous rectangular cushion", density: 0.28, baseFreqs: [85, 190, 390], decayTime: 1.1, noiseMix: 0.18, tags: ["foam", "soft", "slow recovery"] },
      { name: "Slinky", description: "A coiled spring walks and rattles with elastic oscillation.", color: "#9daab4", geometry: "helical metal coil in compact stack", density: 0.51, baseFreqs: [320, 640, 1280], decayTime: 1.55, noiseMix: 0.31, tags: ["coil", "spring", "oscillation"] },
      { name: "Leather Glove", description: "A supple glove folds with soft creases and muted friction.", color: "#84553f", geometry: "five-fingered flexible leather shell", density: 0.36, baseFreqs: [150, 330, 670], decayTime: 0.74, noiseMix: 0.42, tags: ["leather", "fold", "soft"] },
      { name: "Rubber Band", description: "A taut band twangs with a short, elastic pitch.", color: "#d2ba50", geometry: "thin stretched loop with rectangular cross-section", density: 0.2, baseFreqs: [390, 780, 1560], decayTime: 0.52, noiseMix: 0.16, tags: ["tension", "twang", "elastic"] },
      { name: "Vinyl Record", description: "A flexible grooved disc flexes with a warm surface crackle.", color: "#302d3e", geometry: "thin grooved disc with center spindle hole", density: 0.48, baseFreqs: [220, 440, 880], decayTime: 1.25, noiseMix: 0.3, tags: ["vinyl", "grooves", "flex"] },
      { name: "Plush Toy", description: "A stuffed fabric animal compresses with a gentle muffled rustle.", color: "#e6a763", geometry: "soft rounded animal silhouette with stitched seams", density: 0.24, baseFreqs: [110, 250, 520], decayTime: 0.9, noiseMix: 0.52, tags: ["plush", "stuffed", "fabric"] },
      { name: "Stress Ball", description: "A gel-filled ball deforms and squeezes back into shape.", color: "#69c98e", geometry: "squishy rounded ball with slightly indented surface", density: 0.39, baseFreqs: [130, 290, 580], decayTime: 0.82, noiseMix: 0.24, tags: ["squeeze", "gel", "recovery"] },
      { name: "Silicone Sheet", description: "A flexible sheet ripples and slaps with a damped wobble.", color: "#5baabd", geometry: "thin translucent flexible rectangular sheet", density: 0.32, baseFreqs: [200, 470, 940], decayTime: 0.7, noiseMix: 0.39, tags: ["silicone", "sheet", "wobble"] },
    ],
    actions: [
      { key: "compress", label: "Soft Compression", driver: "soft body compresses with a damped squish and release", intensity: 0.54, durationMs: 1050, tint: "#d99bc5", frequencyHz: 280 },
      { key: "bounce", label: "Elastic Bounce", driver: "elastic form rebounds in diminishing rhythmic bounces", intensity: 0.7, durationMs: 1650, tint: "#ff8e69", frequencyHz: 620 },
      { key: "stretch", label: "Tension Stretch", driver: "material stretches taut with rising squeak and twang", intensity: 0.62, durationMs: 1300, tint: "#9b8be4", frequencyHz: 1020 },
      { key: "squeak", label: "Rubber Squeak", driver: "friction across soft rubber creates a short high squeal", intensity: 0.46, durationMs: 780, tint: "#b6df66", frequencyHz: 1480 },
      { key: "flutter", label: "Soft Flutter", driver: "flexible surface flaps and wobbles with muted air movement", intensity: 0.4, durationMs: 1400, tint: "#71c6d2", frequencyHz: 530 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[8],
    objects: [
      { name: "Nebula Cloud", description: "A vast luminous gas cloud with slow turbulent wisps.", color: "#9b62e8", geometry: "billowing translucent cloud with curling filaments", density: 0.08, baseFreqs: [35, 90, 210], decayTime: 3.0, noiseMix: 0.7, tags: ["nebula", "gas", "cosmic"] },
      { name: "Warp Gate", description: "A circular space-time aperture ripples with a synthetic hum.", color: "#38d7e8", geometry: "concentric luminous portal rings around dark aperture", density: 0.12, baseFreqs: [110, 330, 990], decayTime: 2.4, noiseMix: 0.36, tags: ["portal", "warp", "energy"] },
      { name: "Moon Rock", description: "A porous lunar stone with a dry, low-gravity clatter.", color: "#92949f", geometry: "pitted angular rock with shallow craters", density: 0.88, baseFreqs: [125, 280, 560], decayTime: 0.95, noiseMix: 0.26, tags: ["lunar", "porous", "rock"] },
      { name: "Satellite Dish", description: "A parabolic receiver pivots toward a distant signal.", color: "#bccbd1", geometry: "shallow parabolic dish on articulated mount", density: 0.68, baseFreqs: [420, 840, 1680], decayTime: 1.0, noiseMix: 0.22, tags: ["satellite", "signal", "dish"] },
      { name: "Alien Crystal", description: "An impossible crystalline shard pulses with alien overtones.", color: "#53f0c0", geometry: "asymmetric floating shard with luminous facets", density: 0.59, baseFreqs: [510, 1020, 2040], decayTime: 2.8, noiseMix: 0.12, tags: ["alien", "crystal", "pulse"] },
      { name: "Asteroid", description: "A tumbling irregular body trails fine cosmic debris.", color: "#786e70", geometry: "irregular cratered mass with small orbiting fragments", density: 0.94, baseFreqs: [30, 88, 230], decayTime: 1.7, noiseMix: 0.38, tags: ["asteroid", "crater", "debris"] },
      { name: "Hologram Projector", description: "A projector builds a flickering volumetric image from light.", color: "#49dffc", geometry: "small emitter beneath translucent scanline volume", density: 0.1, baseFreqs: [360, 900, 1800], decayTime: 0.9, noiseMix: 0.42, tags: ["hologram", "scanline", "projection"] },
      { name: "Ion Thruster", description: "A blue ion plume streams from an efficient spacecraft engine.", color: "#6c9dff", geometry: "compact nozzle with narrow luminous exhaust plume", density: 0.18, baseFreqs: [160, 480, 1280], decayTime: 1.6, noiseMix: 0.49, tags: ["ion", "thruster", "plume"] },
      { name: "Black Hole", description: "A dark singularity bends glowing matter into an accretion ring.", color: "#572f91", geometry: "dark sphere inside warped luminous accretion disk", density: 1.0, baseFreqs: [22, 65, 170], decayTime: 3.4, noiseMix: 0.55, tags: ["singularity", "gravity", "accretion"] },
      { name: "Cryo Pod", description: "A sealed cryogenic capsule vents cold vapor and status light.", color: "#88c7e8", geometry: "transparent capsule with sealed rim and vapor ports", density: 0.7, baseFreqs: [180, 390, 780], decayTime: 1.5, noiseMix: 0.4, tags: ["cryo", "capsule", "vapor"] },
    ],
    actions: [
      { key: "pulse", label: "Quantum Pulse", driver: "contained energy releases a measured synthetic pulse", intensity: 0.68, durationMs: 1250, tint: "#8a70ff", frequencyHz: 880 },
      { key: "warp", label: "Warp Distortion", driver: "space bends with a rising tonal sweep and phase smear", intensity: 0.82, durationMs: 1900, tint: "#36d8e9", frequencyHz: 520 },
      { key: "signal", label: "Alien Signal", driver: "encoded transmission flickers through modulated spectral tones", intensity: 0.46, durationMs: 1600, tint: "#69ffca", frequencyHz: 1480 },
      { key: "vent", label: "Cryo Vent", driver: "pressurized coolant releases in a cold vapor hiss", intensity: 0.58, durationMs: 1100, tint: "#a1e8ff", frequencyHz: 690 },
      { key: "gravity", label: "Gravity Well", driver: "low gravitational pull deepens into a resonant space drone", intensity: 0.9, durationMs: 2300, tint: "#6845aa", frequencyHz: 64 },
    ],
  },
  {
    category: OBJECT_CATEGORIES[9],
    objects: [
      { name: "Glass Skyscraper", description: "A towering glazed facade catches wind and city resonance.", color: "#78b5ce", geometry: "tall rectangular tower with reflective window grid", density: 0.76, baseFreqs: [65, 180, 420], decayTime: 2.2, noiseMix: 0.28, tags: ["tower", "glass", "wind"] },
      { name: "Subway Tunnel", description: "A curved underground passage amplifies distant rail noise.", color: "#626b72", geometry: "long arched tunnel with repeating ribs", density: 0.89, baseFreqs: [42, 110, 300], decayTime: 2.8, noiseMix: 0.36, tags: ["tunnel", "echo", "transit"] },
      { name: "Suspension Bridge", description: "Cables and deck flex under traffic and wind load.", color: "#b35143", geometry: "long deck hung from towers by cable fan", density: 0.82, baseFreqs: [38, 95, 240], decayTime: 2.0, noiseMix: 0.25, tags: ["bridge", "cables", "flex"] },
      { name: "Brick Archway", description: "A sturdy masonry arch returns a short, warm echo.", color: "#a45e46", geometry: "curved brick vault on paired stone supports", density: 0.95, baseFreqs: [140, 320, 640], decayTime: 1.7, noiseMix: 0.18, tags: ["brick", "arch", "masonry"] },
      { name: "Street Manhole", description: "A cast-iron cover rattles inside a rain-darkened street.", color: "#555a58", geometry: "round patterned cover set into pavement ring", density: 0.93, baseFreqs: [210, 470, 920], decayTime: 1.0, noiseMix: 0.32, tags: ["street", "iron", "rattle"] },
      { name: "Rooftop Water Tank", description: "A raised tank and support frame creak above the city.", color: "#537f9b", geometry: "cylindrical tank on a lattice support tower", density: 0.78, baseFreqs: [95, 230, 510], decayTime: 1.6, noiseMix: 0.27, tags: ["rooftop", "tank", "metal frame"] },
      { name: "Construction Crane", description: "A lattice boom swings with cable tension and motor hum.", color: "#e6b93d", geometry: "tower mast with long lattice boom and hanging hook", density: 0.84, baseFreqs: [72, 190, 460], decayTime: 1.4, noiseMix: 0.34, tags: ["crane", "cable", "construction"] },
      { name: "Neon Sign", description: "A glass tube sign flickers against an urban wall.", color: "#ff4cbd", geometry: "bent luminous tube mounted on dark backing", density: 0.3, baseFreqs: [280, 720, 1440], decayTime: 1.15, noiseMix: 0.2, tags: ["neon", "glass tube", "flicker"] },
      { name: "City Mannequin", description: "A fabric-draped storefront figure moves like a quiet sentinel.", color: "#b8a99b", geometry: "human-shaped display form with draped cloth", density: 0.4, baseFreqs: [120, 280, 590], decayTime: 0.88, noiseMix: 0.3, tags: ["urban", "fabric", "display"] },
      { name: "Storm Drain", description: "A grated curb inlet gulps runoff into a resonant culvert.", color: "#515e63", geometry: "slotted iron grate above narrow drain channel", density: 0.86, baseFreqs: [160, 340, 710], decayTime: 1.45, noiseMix: 0.52, tags: ["drain", "runoff", "grate"] },
    ],
    actions: [
      { key: "traffic", label: "Urban Traffic Wash", driver: "street traffic swells past with tire hiss and distant engine rumble", intensity: 0.62, durationMs: 2100, tint: "#f09a54", frequencyHz: 250 },
      { key: "construction", label: "Construction Impact", driver: "building work sends a hard structural thud through the frame", intensity: 0.78, durationMs: 1200, tint: "#e6bd52", frequencyHz: 390 },
      { key: "rain", label: "City Rainfall", driver: "rain patters on pavement, glass, and metal street fixtures", intensity: 0.7, durationMs: 1750, tint: "#79b9d3", frequencyHz: 1120 },
      { key: "cable", label: "Cable Tension", driver: "loaded cables tighten with a structural groan and low twang", intensity: 0.58, durationMs: 1450, tint: "#b4a57a", frequencyHz: 180 },
      { key: "reverb", label: "Alleyway Reverb", driver: "a short urban impact echoes between hard city surfaces", intensity: 0.5, durationMs: 1900, tint: "#a5b3c2", frequencyHz: 560 },
    ],
  },
];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const slugify = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const OBJECTS_CATALOG: ObjectProfile[] = CATALOG_SEEDS.flatMap(
  ({ category, objects, actions }) =>
    objects.map((seed, index): ObjectProfile => {
      const id = `${category.id}/${slugify(seed.name)}`;
      const variation = index + 1;
      return {
        id,
        name: seed.name,
        category: category.id,
        archetype: category.archetype,
        description: seed.description,
        color: seed.color,
        geometry: seed.geometry,
        roughness: Number(clamp(0.22 + seed.noiseMix * 0.58 + (variation % 3) * 0.035, 0.08, 0.96).toFixed(3)),
        metallicness: Number(clamp(
          category.archetype === "METALLIC_RESONATOR" ? 0.72 + (variation % 4) * 0.055
            : category.archetype === "MECHANICAL_ROTOR" ? 0.42 + (variation % 4) * 0.07
              : category.archetype === "URBAN" ? 0.16 + (variation % 4) * 0.09
                : category.archetype === "SCI_FI" ? 0.2 + (variation % 4) * 0.08
                  : 0.025 + (variation % 3) * 0.035,
          0, 1).toFixed(3)),
        scale: Number((0.72 + ((variation * 7) % 9) * 0.105).toFixed(3)),
        emissive: Number(clamp(
          category.archetype === "FIRE_PLASMA" ? 0.38 + (variation % 5) * 0.12
            : category.archetype === "SCI_FI" ? 0.12 + (variation % 4) * 0.095
              : seed.color === "#ff4cbd" ? 0.32
                : 0.015 + (variation % 3) * 0.018,
          0, 1).toFixed(3)),
        density: seed.density,
        fractureCount: category.archetype === "BRITTLE_SOLID" ? 8 + (variation % 8) * 3
          : category.archetype === "GRANULAR_TERRAIN" ? 5 + (variation % 6) * 4
            : category.archetype === "METALLIC_RESONATOR" ? 2 + (variation % 5) * 2
              : category.archetype === "WOOD_ORGANIC" ? 3 + (variation % 5) * 2
                : category.archetype === "URBAN" ? 2 + (variation % 4) * 3
                  : 1 + (variation % 5) * 2,
        baseFreqs: [...seed.baseFreqs] as [number, number, number],
        decayTime: seed.decayTime,
        noiseMix: seed.noiseMix,
        tags: [...seed.tags],
        actions: actions.map((action): ObjectAction => ({
          id: `${id}/${action.key}`,
          label: action.label,
          driver: action.driver,
          intensity: Number(clamp(action.intensity + (((variation + actions.indexOf(action)) % 3) - 1) * 0.035, 0, 1).toFixed(3)),
          durationMs: Math.max(100, Math.round(action.durationMs * (0.94 + (variation % 4) * 0.04))),
          tint: action.tint,
          frequencyHz: Math.max(20, Math.round(action.frequencyHz * (0.94 + (variation % 5) * 0.025))),
        })),
      };
    }),
);

export function getObjectById(id: string): ObjectProfile | undefined {
  return OBJECTS_CATALOG.find((object) => object.id === id);
}
