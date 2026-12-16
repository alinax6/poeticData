/*
 * What the Forest Became
 * Step-by-step illustrated story about forest loss in the Brazilian Amazon (2013).
 *
 * Data comes from data.json.
 * The scene is a 10 x 10 isometric grid; 100 trees = all forest lost in 2013.
 * Each entry in buildSteps() defines the cleared groups, sky, panel and text.
 * Drawings are PNGs in images/ (see IMAGE_FILES), with SVG fallbacks.
 */

// Settings
const SETTINGS = {
  dataFile: "data.json",

  imageFolder: "images/",

  gridSize: 10,                 // 10 x 10 = 100 cells
  hectaresPerIcon: 100000,      // timeline: hectares per block
  worldHectaresPerIcon: 200000, // world chart: hectares per icon
  campusHectares: 60.7,         // Tufts Medford/Somerville campus (~150 acres)
  soccerFieldHectares: 0.714,   // one soccer pitch
  useWobble: true,              // animated line wobble
  forestWobbleSpeed: 400,       // ms between grid wobble frames
};

// Artwork
const IMAGE_FILES = {
  // forest
  tree: "tree.png",

  // ground tiles, 1000 x 620 px
  tileForest: "tileForest.png",
  tilePasture: "tilePasture.png",
  tileSmallFarm: "tileSmallFarm.png",
  tileCrops: "tileCrops.png",
  tileLogging: "tileLogging.png",
  tileFire: "tileFire.png",
  tileOther: "tileOther.png",
  tileBrazil: "tileBrazil.png",
  tileWorld: "tileWorld.png",

  // replacements
  cow: "cow.png",
  smallFarm: "smallFarm.png",
  soy: "soy.png",
  logging: "logging.png",
  fire: "fire.png",
  road: "road.png",

  // misc
  stump: "stump.png",
  plantationTree: "plantationTree.png",
  toucan: "toucan.png",
  frog: "frog.png",
  butterfly: "butterfly.png",
  bird: "bird.png",
  cloud: "cloud.png",
  sun: "sun.png",
  leaf: "leaf.png",
  arrow: "arrow.png",
};

// Chart color, replacement drawing and tile for each driver
const GROUP_STYLE = {
  pasture:      { color: "#c4d06f", image: "cow",       tile: "tilePasture",   shortName: "pasture" },
  smallFarming: { color: "#c08d58", image: "smallFarm", tile: "tileSmallFarm", shortName: "small farms" },
  crops:        { color: "#e9b546", image: "soy",       tile: "tileCrops",     shortName: "soy and other crops" },
  logging:      { color: "#8a9a55", image: "logging",   tile: "tileLogging",   shortName: "logging" },
  fire:         { color: "#5d5550", image: "fire",      tile: "tileFire",      shortName: "fire" },
  other:        { color: "#a8a397", image: "road",      tile: "tileOther",     shortName: "everything else" },
};

// Clearing order, front of the grid first
const CLEAR_ORDER = ["pasture", "smallFarming", "logging", "crops", "fire", "other"];

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Screen sizes. Keep these two in sync with the @media queries in style.css.
// Phone held upright: the note card moves under the picture.
const PHONE_PORTRAIT_QUERY = "(max-width: 760px)";
// Any phone (upright or sideways): panels and charts use their smaller sizes.
const COMPACT_SCREEN_QUERY = "(max-width: 760px), (max-height: 500px)";
// Below 780px wide: the scale key ("1 tree = …") moves to just above the note card.
// (779.98 instead of 779 so screens with fractional widths, like 779.5px, still count.)
const SCALE_KEY_ABOVE_CARD_QUERY = "(max-width: 779.98px)";
const isCardBelowPicture = () => window.matchMedia(PHONE_PORTRAIT_QUERY).matches;
const isScaleKeyAboveCard = () => window.matchMedia(SCALE_KEY_ABOVE_CARD_QUERY).matches;
const isCompactScreen = () => window.matchMedia(COMPACT_SCREEN_QUERY).matches;

// Helpers
const byId = (id) => document.getElementById(id);
const formatNumber = (number) => Math.round(number).toLocaleString("en-US");
const formatMillions = (number) => (number / 1e6).toFixed(1);

// Seeded PRNG (mulberry32) so the layout is identical on every load
function makeSeededRandom(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Largest-remainder rounding: integer units that sum to totalUnits
function splitIntoWholeUnits(valuesByKey, totalUnits) {
  const total = Object.values(valuesByKey).reduce((sum, value) => sum + value, 0);
  const exact = {};
  const units = {};
  for (const key in valuesByKey) {
    exact[key] = (valuesByKey[key] / total) * totalUnits;
    units[key] = Math.floor(exact[key]);
  }
  let leftover = totalUnits - Object.values(units).reduce((sum, value) => sum + value, 0);
  const byRemainder = Object.keys(exact).sort((a, b) => (exact[b] - units[b]) - (exact[a] - units[a]));
  for (let i = 0; i < leftover; i++) units[byRemainder[i]] += 1;
  return units;
}

function saveToBrowser(key, value) {
  try { localStorage.setItem(key, value); } catch (error) { /* storage unavailable */ }
}
function readFromBrowser(key) {
  try { return localStorage.getItem(key); } catch (error) { return null; }
}

// Images
function imagePath(imageName) {
  return SETTINGS.imageFolder + IMAGE_FILES[imageName];
}

// <img> markup for an IMAGE_FILES entry
function artImage(imageName, extraAttributes = "") {
  return `<img src="${imagePath(imageName)}" alt="" draggable="false" data-art="${imageName}" ${extraAttributes}>`;
}

// Static <img data-art> tags in index.html get their src here
function loadPageImages() {
  document.querySelectorAll("img[data-art]").forEach((image) => {
    if (!image.getAttribute("src")) image.src = imagePath(image.dataset.art);
  });
}

// Swap in the placeholder SVG when a PNG fails to load
function useFallback(image) {
  if (image.dataset.usingFallback) return;
  image.dataset.usingFallback = "true";
  image.src = placeholderDrawing(image.dataset.art);
}
document.addEventListener("error", (event) => {
  const image = event.target;
  if (image.tagName === "IMG" && image.dataset.art) useFallback(image);
}, true);

// Placeholder SVGs
const INK_COLOR = "#2b2a26";
const GRASS_COLOR = "#5b7a32";

function ink(width = 2.6, color = INK_COLOR) {
  return `stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
}

function svgImage(viewBox, drawing) {
  return "data:image/svg+xml," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${drawing}</svg>`
  );
}

function tileDrawing(color) {
  const leftSide = "0,25 50,50 50,62 0,37";
  const rightSide = "50,50 100,25 100,37 50,62";
  const top = "50,0 100,25 50,50 0,25";
  return svgImage("0 0 100 62", `
    <polygon points="${leftSide}" fill="${color}"/>
    <polygon points="${leftSide}" fill="rgba(0,0,0,0.16)" ${ink(1.2)}/>
    <polygon points="${rightSide}" fill="${color}"/>
    <polygon points="${rightSide}" fill="rgba(0,0,0,0.3)" ${ink(1.2)}/>
    <polygon points="${top}" fill="${color}" ${ink(1.2)}/>`);
}

function soyRows() {
  let rows = "";
  [62, 74, 86].forEach((rowY, rowIndex) => {
    for (let x = 18 + rowIndex * 3; x <= 82; x += 13) {
      rows += `<path d="M${x} ${rowY} q-6 -9 0 -14 q6 5 0 14 z" fill="#7fa04a" ${ink(1.8)}/>`;
    }
    rows += `<path d="M12 ${rowY + 1} L88 ${rowY + 1}" fill="none" stroke-dasharray="3 4" ${ink(1.4)}/>`;
  });
  return rows;
}

const PLACEHOLDERS = {
  tree: () => svgImage("0 0 100 140", `
    <path d="M44 138 L46 86 L54 86 L56 138 Z" fill="#7a5233" ${ink(2.5)}/>
    <circle cx="50" cy="52" r="30" fill="#4f7a37" ${ink(2.5)}/>
    <circle cx="30" cy="70" r="20" fill="#5f8d42" ${ink(2.5)}/>
    <circle cx="70" cy="70" r="20" fill="#5f8d42" ${ink(2.5)}/>
    <circle cx="50" cy="28" r="18" fill="#6f9a45" ${ink(2.5)}/>`),

  tileForest: () => tileDrawing("#557d3b"),
  tilePasture: () => tileDrawing("#c4d06f"),
  tileSmallFarm: () => tileDrawing("#c08d58"),
  tileCrops: () => tileDrawing("#e9b546"),
  tileLogging: () => tileDrawing("#8a9a55"),
  tileFire: () => tileDrawing("#5d5550"),
  tileOther: () => tileDrawing("#a8a397"),
  tileBrazil: () => tileDrawing("#c8553d"),
  tileWorld: () => tileDrawing("#9d958a"),

  cow: () => svgImage("0 0 100 100", `
    <path d="M10 90 q4 -9 6 0 M18 90 q2 -7 5 0 M78 90 q3 -8 5 0 M86 90 q2 -6 4 0" fill="none" ${ink(2.6, GRASS_COLOR)}/>
    <path d="M29 54 q-7 4 -5 14" fill="none" ${ink()}/>
    <rect x="29" y="47" width="44" height="25" rx="11" fill="#fdfaf2" ${ink()}/>
    <ellipse cx="42" cy="56" rx="7" ry="5" fill="${INK_COLOR}"/>
    <ellipse cx="62" cy="64" rx="5" ry="3.5" fill="${INK_COLOR}"/>
    <path d="M35 71 v15 M44 72 v15 M59 72 v15 M67 71 v15" fill="none" ${ink()}/>
    <ellipse cx="76" cy="48" rx="9" ry="8" fill="#fdfaf2" ${ink()}/>
    <path d="M70 42 l-5 -5 M82 42 l5 -5" fill="none" ${ink()}/>
    <ellipse cx="81" cy="53" rx="5" ry="3.5" fill="#e9a99f" ${ink(1.8)}/>
    <circle cx="74" cy="46" r="1.3" fill="${INK_COLOR}"/>`),

  smallFarm: () => svgImage("0 0 100 100", `
    <path d="M10 88 l5 -7 l5 7 M78 88 l4 -6 l4 6 M86 88 l4 -6 l4 6" fill="none" ${ink(2.6, GRASS_COLOR)}/>
    <rect x="33" y="52" width="34" height="32" fill="#f2e3c6" ${ink()}/>
    <path d="M27 54 L50 33 L73 54 Z" fill="#c8553d" ${ink()}/>
    <rect x="45" y="66" width="10" height="18" fill="#8a5a3b" ${ink()}/>
    <rect x="37" y="58" width="8" height="7" fill="#cfe3e6" ${ink(1.8)}/>
    <path d="M60 40 v-8 h5 v12" fill="#8a5a3b" ${ink()}/>
    <path d="M62 28 q4 -5 0 -10 q-4 -4 1 -9" fill="none" ${ink(2, "#9d958a")}/>`),

  soy: () => svgImage("0 0 100 100", soyRows()),

  logging: () => svgImage("0 0 100 100", `
    <path d="M16 88 q2 -6 5 0 M80 88 q2 -6 5 0" fill="none" ${ink(2.6, GRASS_COLOR)}/>
    <path d="M34 62 v18 q16 9 32 0 v-18" fill="#8a5a3b" ${ink()}/>
    <ellipse cx="50" cy="62" rx="16" ry="6" fill="#e6c690" ${ink()}/>
    <ellipse cx="50" cy="62" rx="9" ry="3.2" fill="none" ${ink(1.6)}/>
    <ellipse cx="50" cy="62" rx="3.5" ry="1.3" fill="none" ${ink(1.4)}/>
    <path d="M66 74 l12 -6" fill="none" ${ink()}/>
    <path d="M14 82 L40 88" fill="none" ${ink(6, "#8a5a3b")}/>`),

  fire: () => svgImage("0 0 100 100", `
    <path d="M18 88 q32 -24 64 0 z" fill="#6b6460" ${ink()}/>
    <circle cx="38" cy="83" r="2.4" fill="#e8833a"/>
    <circle cx="58" cy="80" r="2" fill="#e8833a"/>
    <circle cx="66" cy="85" r="1.8" fill="#f4c65b"/>
    <path d="M50 80 q-9 -11 1 -22 q1 9 6 10 q2 -6 -1 -12 q10 9 3 24 z" fill="#e8833a" ${ink(2)}/>
    <path d="M40 56 q-9 -10 2 -19 q10 -8 -1 -20" fill="none" ${ink(3, "#9d958a")}/>
    <path d="M60 52 q8 -9 -1 -17" fill="none" ${ink(2.4, "#b5ada3")}/>`),

  road: () => svgImage("0 0 100 100", `
    <path d="M6 90 L94 90 L80 76 L20 76 Z" fill="#7d776e" ${ink()}/>
    <path d="M30 83 h10 M48 83 h10 M66 83 h8" fill="none" ${ink(2.4, "#f4c65b")}/>
    <path d="M46 75 L54 75 L50 50 Z" fill="#e8833a" ${ink()}/>
    <path d="M47.5 66 h5" fill="none" ${ink(3, "#fdfaf2")}/>
    <ellipse cx="25" cy="70" rx="7" ry="5" fill="#a8a397" ${ink()}/>
    <ellipse cx="74" cy="69" rx="9" ry="6" fill="#bdb7aa" ${ink()}/>`),

  stump: () => svgImage("0 0 100 100", `
    <path d="M32 60 v20 q18 10 36 0 v-20" fill="#8a5a3b" ${ink()}/>
    <ellipse cx="50" cy="60" rx="18" ry="7" fill="#e6c690" ${ink()}/>
    <ellipse cx="50" cy="60" rx="9" ry="3.4" fill="none" ${ink(1.6)}/>`),

  plantationTree: () => svgImage("0 0 100 100", `
    <rect x="47" y="56" width="6" height="32" fill="#8a5a3b" ${ink(2)}/>
    <circle cx="50" cy="44" r="18" fill="#6f9a45" ${ink()}/>
    <path d="M30 89 h40" fill="none" ${ink()}/>`),

  toucan: () => svgImage("0 0 100 100", `
    <ellipse cx="44" cy="58" rx="18" ry="22" fill="${INK_COLOR}"/>
    <circle cx="48" cy="40" r="11" fill="${INK_COLOR}"/>
    <path d="M56 36 q30 -2 34 10 q-18 6 -34 0 z" fill="#f4c65b" ${ink()}/>
    <ellipse cx="44" cy="52" rx="8" ry="9" fill="#fdfaf2"/>
    <circle cx="50" cy="38" r="2.4" fill="#cfe3e6"/>`),

  frog: () => svgImage("0 0 100 100", `
    <ellipse cx="50" cy="62" rx="26" ry="18" fill="#6fae5a" ${ink()}/>
    <circle cx="36" cy="44" r="9" fill="#6fae5a" ${ink()}/>
    <circle cx="64" cy="44" r="9" fill="#6fae5a" ${ink()}/>
    <circle cx="36" cy="44" r="3.5" fill="${INK_COLOR}"/>
    <circle cx="64" cy="44" r="3.5" fill="${INK_COLOR}"/>
    <path d="M40 66 q10 7 20 0" fill="none" ${ink()}/>`),

  butterfly: () => svgImage("0 0 100 100", `
    <path d="M50 50 q-30 -34 -36 -6 q2 18 36 6 z" fill="#e8833a" ${ink()}/>
    <path d="M50 50 q30 -34 36 -6 q-2 18 -36 6 z" fill="#e8833a" ${ink()}/>
    <path d="M50 50 q-20 12 -16 26 q12 2 16 -26 z M50 50 q20 12 16 26 q-12 2 -16 -26 z" fill="#f4c65b" ${ink()}/>
    <path d="M50 34 v34" fill="none" ${ink(3.5)}/>`),

  bird: () => svgImage("0 0 100 60", `<path d="M10 40 q20 -22 40 0 q20 -22 40 0" fill="none" ${ink(5)}/>`),

  cloud: () => svgImage("0 25 100 50", `
    <path d="M20 70 q-14 0 -12 -14 q2 -12 16 -10 q4 -18 24 -16 q16 2 18 16 q16 -4 20 10 q2 14 -14 14 z" fill="#fdfaf2" ${ink(2)}/>`),

  sun: () => svgImage("0 0 100 100", `<circle cx="50" cy="50" r="46" fill="#f4c65b" ${ink(3)}/>`),

  leaf: () => svgImage("0 0 100 100", `<path d="M10 50 q30 -40 80 0 q-50 40 -80 0 z" fill="#6f9a45" ${ink(5)}/>`),

  arrow: () => svgImage("0 0 60 58", `
    <path d="M30 4 C 18 18, 44 30, 30 52" fill="none" ${ink(2.5)}/>
    <path d="M21 44 L30 53 L37 42" fill="none" ${ink(2.5)}/>`),
};

const placeholderCache = {};
function placeholderDrawing(imageName) {
  if (!placeholderCache[imageName]) placeholderCache[imageName] = PLACEHOLDERS[imageName]();
  return placeholderCache[imageName];
}

// State
const story = {
  data: null,
  groups: {},          // 2013 driver groups, keyed by group key
  steps: [],
  currentStep: 0,
  perspective: readFromBrowser("forest-perspective") || "forest",
  guess: readFromBrowser("forest-guess"),
  cells: [],           // one entry per grid cell
  usableArea: null,    // scene area not covered by the note card
  openedAt: Date.now(),
  navigationCount: 0,
  focusBeforeAbout: null,  // restored when the dialog closes
  swipeStart: null,
  ignoreNextClick: false,
  counterTimer: null,
  worldYear: 2013,
};

// Steps
// Each step sets the scene and the copy for both perspectives. Numbers are read from data.json.
function buildSteps() {
  const data = story.data;
  const focus = data.amazon.focus;
  const groups = story.groups;
  const highlights = data.highlights;
  const hectaresPerTree = focus.hectaresPerTree;
  const fieldsPerTree = hectaresPerTree / SETTINGS.soccerFieldHectares;
  const brazilShareTrees = Math.round(highlights.brazilShareOfWorldNetLoss2025 * 100);

  return [
    {
      kicker: "The Brazilian Amazon, 2013",
      cleared: [],
      sky: "day",
      forest: `<p>This is a forest of 100 trees, representing the forest lost in Brazilian Amazon.</p>`,
      land: `<p>This is land. 1.3 million hectares of the Brazilian Amazon, shown as 100 trees.</p>`,
    },
    {
      kicker: "One tree = a lot of forest",
      cleared: [],
      sky: "day",
      forest: `<p>Each tree here stands for <b>${formatNumber(hectaresPerTree)} hectares</b> (~32,790 acres), an area roughly the land size of Boston.</p>
               <p>Together, these 100 trees are all the forest the Brazilian Amazon lost in 2013: <b>${formatNumber(focus.totalHectares)} hectares</b>.</p>`,
      land: `<p>Each tree here stands for <b>${formatNumber(hectaresPerTree)} hectares</b> (~32,790 acres), or about <b>${formatNumber(fieldsPerTree)} soccer fields</b>.</p>
             <p>All 100 together are the <b>${formatNumber(focus.totalHectares)} hectares</b> of Amazon forest that were cleared, burned, or cut in 2013.</p>`,
    },
    {
      kicker: "Your guess",
      cleared: [],
      sky: "day",
      panel: "guess",
      forest: `<p>Before the trees start to change, take a guess.</p><p>What do you think <b>most</b> of this forest was cleared for?</p>`,
      land: `<p>Before the land changes, take a guess.</p><p>Who or what was the cause of <b>most</b> of the cleared land?</p>`,
    },
    {
      kicker: "Pasture",
      cleared: ["pasture"],
      highlight: ["pasture"],
      sky: "day",
      birds: true,
      label: `${groups.pasture.trees} trees → pasture`,
      forest: `<p><b>${groups.pasture.trees} of 100</b> became pasture. The canopy was replaced with open grass and cattle.</p>`,
      land: `<p><b>${groups.pasture.trees} of 100</b> were cleared for cattle. Pasture was the biggest driver of forest loss in every year from 2001 to 2013.</p>`,
    },
    {
      kicker: "Small-scale farming",
      cleared: ["pasture", "smallFarming"],
      highlight: ["smallFarming"],
      sky: "day",
      label: `${groups.smallFarming.trees} trees → small farms`,
      forest: `<p><b>${groups.smallFarming.trees}</b> became small farms. Houses, small farms, and a few fields were cut out from the edge of the forest.</p>`,
      land: `<p><b>${groups.smallFarming.trees}</b> were cleared by small-scale farmers, often families clearing a little land at a time to grow food and make a living.</p>`,
    },
    {
      kicker: "Selective logging",
      cleared: ["pasture", "smallFarming", "logging"],
      highlight: ["logging"],
      sky: "day",
      label: `${groups.logging.trees} trees → logging`,
      forest: `<p><b>${groups.logging.trees}</b> were logged. The forest is thinner, drier, and easier to burn.</p>`,
      land: `<p><b>${groups.logging.trees}</b> were selectively logged. The most valuable trees were cut and hauled out for timber.</p>`,
    },
    {
      kicker: "Commercial crops",
      cleared: ["pasture", "smallFarming", "logging", "crops"],
      highlight: ["crops"],
      sky: "dusk",
      label: `${groups.crops.trees} trees → soy & crops`,
      forest: `<p><b>${groups.crops.trees}</b> became rows of soy and other commercial crops.</p>`,
      land: `<p><b>${groups.crops.trees}</b> became commercial crops like soy, much of it grown as animal feed.</p>`,
    },
    {
      kicker: "Fire and everything else",
      cleared: ["pasture", "smallFarming", "logging", "crops", "fire", "other"],
      highlight: ["fire", "other"],
      sky: "smoke",
      label: `${groups.fire.trees} burned · ${groups.other.trees} everything else`,
      forest: `<p><b>${groups.fire.trees}</b> burned. The last <b>${groups.other.trees}</b> were lost to roads, mines, tree plantations, other buildings, and natural causes like storms.</p>`,
      land: `<p><b>${groups.fire.trees}</b> burned. The other <b>${groups.other.trees}</b> made way for roads, mines, tree plantations and other buildings, or were lost to natural causes like storms.</p>`,
    },
    {
      kicker: "What the forest became",
      cleared: CLEAR_ORDER,
      sky: "dusk",
      zoom: 0.9,
      forest: () => guessResultText() + `<p>The faint outlines are the trees that used to stand there.</p>`,
      land: () => guessResultText() + `<p>Cattle, small farms, and logging together account for <b>${groups.pasture.trees + groups.smallFarming.trees + groups.logging.trees} of 100</b> trees.</p>`,
    },
    {
      kicker: "2001 to 2013",
      cleared: CLEAR_ORDER,
      sky: "dusk",
      panel: "timeline",
      forest: `<p>From 2001 to 2013, the yearly forest loss in the Brazilian Amazon fell by <b>${Math.round(-highlights.amazonLossChange2001to2013 * 100)}%</b>.</p><p>Each block is 100,000 hectares.</p>`,
      land: `<p>The total went down, but the reason stayed the same. <b>Pasture</b> was the biggest reason forest was cleared in every year.</p><p>Each block is 100,000 hectares.</p>`,
    },
    {
      kicker: "Zoom out: the world, 2011–2015",
      cleared: CLEAR_ORDER,
      sky: "dusk",
      panel: "world",
      worldYear: 2013,
      forest: `<p>Now compare the global forest <b>gained</b> minus forest <b>lost</b>.</p>
               <p>Between 2011 and 2015, the world lost about <b>${formatMillions(highlights.worldNetLoss2013)} million hectares</b> a year. Brazil lost the most: <b>${formatMillions(highlights.brazilNetLoss2013)} million</b>.</p>`,
      land: `<p>Countries report their forests based on forest <b>gained</b> minus forest <b>lost</b>.</p>
             <p>In 2011–2015, Brazil's net loss was <b>${formatMillions(highlights.brazilNetLoss2013)} million hectares</b> a year, the most of any country. China gained the most.</p>`,
    },
    {
      kicker: "Ten years later: 2021–2025",
      cleared: CLEAR_ORDER,
      sky: "smoke",
      panel: "world",
      worldYear: 2025,
      forest: `<p>Ten years later, net forest loss is higher. In 2021–2025, the world's net loss grew to <b>${formatMillions(highlights.worldNetLoss2025)} million hectares</b> a year.</p>
               <p>Brazil's grew to <b>${formatMillions(highlights.brazilNetLoss2025)} million</b>.</p>`,
      land: `<p>By 2021–2025, Brazil's net loss had grown to <b>${formatMillions(highlights.brazilNetLoss2025)} million hectares</b> a year, while some countries kept gaining forest.</p>`,
    },
    {
      kicker: "What counts as a forest?",
      cleared: CLEAR_ORDER,
      sky: "dusk",
      panel: "plantation",
      forest: `<p>Remember, these numbers are net: forest gained minus forest lost. Both a new tree plantation and an old rainforest count as forest.</p><p>So one hectare of planted trees can cancel out one hectare of rainforest cleared, even though they're nothing alike.</p>`,
      land: `<p>For a country, planting trees in one place can balance out clearing them in another.</p><p>On paper, a eucalyptus plantation and an old rainforest are both just a hectare of forest.</p>`,
    },
    {
      kicker: "Brazil's share",
      cleared: [],
      shareMode: true,
      sky: "smoke",
      label: `${brazilShareTrees} of 100 → Brazil`,
      forest: `<p>Imagine these 100 trees are all the forest the world lost each year in 2021–2025, after counting regrowth.</p><p><b>${brazilShareTrees}</b> of them would be Brazil's.</p>`,
      land: `<p>If these 100 trees were the world's yearly net forest loss in 2021–2025, after counting regrowth, <b>${brazilShareTrees}</b> would come from one country: <strong>Brazil</strong>.</p>`,
    },
    {
      kicker: "While you've been reading",
      cleared: CLEAR_ORDER,
      sky: "night",
      panel: "counter",
      forest: `<p>At its 2021–2025 rate, Brazil loses about <b>${highlights.brazilHectaresLostPerMinute2025} hectares</b> of forest every minute, after counting regrowth.</p>`,
      land: `<p>At its 2021–2025 rate, Brazil's net forest loss is about <b>${highlights.brazilHectaresLostPerMinute2025} hectares</b> a minute, an area the size of the Tufts campus about every ${Math.round(SETTINGS.campusHectares / highlights.brazilHectaresLostPerMinute2025)} minutes.</p>`,
    },
    {
      kicker: "What it becomes",
      cleared: [],
      sky: "dawn",
      forest: `<p>A forest does not just disappear. It becomes something else, such as grass, a farm, a field of soy, a road, etc.</p><p>The question is who decides what it becomes, and how we count it.</p>${endButtons()}`,
      land: `<p>Most cleared trees became something someone needed or wanted: beef, food, timber, soy.</p><p>The question is who decides, who benefits, and how we count what's lost.</p>${endButtons()}`,
    },
  ];
}

function endButtons() {
  return `<p><button class="inline-button" data-action="restart">Start over</button><button class="inline-button" data-action="about">About the data</button></p>`;
}

function guessResultText() {
  const pastureTrees = story.groups.pasture.trees;
  if (!story.guess) {
    return `<p>Most of it became <b>pasture</b>: ${pastureTrees} of 100 trees.</p>`;
  }
  if (story.guess === "pasture") {
    return `<p>You guessed <b>pasture</b>, and you were right: ${pastureTrees} of 100 trees.</p>`;
  }
  const guessedGroup = story.groups[story.guess];
  return `<p>You guessed <b>${GROUP_STYLE[story.guess].shortName}</b> (${guessedGroup.trees} of 100 trees). The biggest was <b>pasture</b>: ${pastureTrees} of 100.</p>`;
}

// Isometric grid
function buildGrid() {
  const gridElement = byId("grid");
  const random = makeSeededRandom(2013);
  const size = SETTINGS.gridSize;
  const brazilTrees = Math.round(story.data.highlights.brazilShareOfWorldNetLoss2025 * 100);

  // frontScore: higher = closer to the viewer, with some jitter
  const squares = [];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      squares.push({ row, column, frontScore: row + column + random() * 4 });
    }
  }
  // Clear from the front edge backward
  squares.sort((a, b) => b.frontScore - a.frontScore);

  // Assign cells to groups using the tree counts in data.json
  let squareIndex = 0;
  for (const groupKey of CLEAR_ORDER) {
    const treeCount = story.groups[groupKey].trees;
    for (let i = 0; i < treeCount; i++) {
      const square = squares[squareIndex];
      square.group = groupKey;
      square.orderInGroup = i;
      square.clearingIndex = squareIndex;
      squareIndex++;
    }
  }

  // Build cell markup
  story.cells = squares.map((square) => {
    const cellElement = document.createElement("div");
    cellElement.className = "cell";
    cellElement.style.setProperty("--group-color", GROUP_STYLE[square.group].color);
    cellElement.style.setProperty("--jitter", (random() * 0.08).toFixed(2));
    // Sway delay increases toward the front so the motion travels like a breeze
    const breezeDelay = -(square.row + square.column) * 0.3 - random() * 0.4;
    cellElement.style.setProperty("--sway-delay", `${breezeDelay.toFixed(2)}s`);

    // Share step: the first N cells in clearing order become Brazil tiles
    const shareTile = square.clearingIndex < brazilTrees ? "tileBrazil" : "tileWorld";

    // Layers: forest tile, cleared tile, share tile, tree, replacement, share stump
    cellElement.innerHTML = `
      ${artImage("tileForest", 'class="tile tile-forest"')}
      ${artImage(GROUP_STYLE[square.group].tile, 'class="tile tile-cleared"')}
      ${artImage(shareTile, 'class="tile tile-share"')}
      ${artImage("tree", 'class="tree"')}
      <div class="replacement">${artImage(GROUP_STYLE[square.group].image)}</div>
      <div class="share-stump">${artImage("stump")}</div>`;

    gridElement.appendChild(cellElement);
    return { ...square, element: cellElement, centerX: 0, centerY: 0, treeTopY: 0 };
  });
}

// On phones the note card sits under the picture, so the card's height decides how much
// room the picture gets. If the card grew with each step's text, long steps would cover the
// forest. Instead, measure the longest text once and keep the card that tall on every step.
// Phones held sideways do the same, so Prev / Next stay in the same spot on every step.
function reserveNoteCardHeight() {
  const card = byId("noteCard");
  const textElement = byId("stepText");
  card.style.minHeight = "";   // back to the card's natural height
  if (!isCompactScreen() || story.steps.length === 0) return;

  // An invisible copy of the text box, the same width, to measure each step's text in
  const measuringBox = document.createElement("div");
  measuringBox.className = "note-text";
  Object.assign(measuringBox.style, {
    position: "absolute",
    visibility: "hidden",
    width: `${textElement.clientWidth}px`,
  });
  byId("noteCard").appendChild(measuringBox);

  // The "What the forest became" text depends on the reader's guess,
  // so measure it with every possible guess and keep the tallest.
  const realGuess = story.guess;
  const possibleGuesses = [null, ...Object.keys(GROUP_STYLE)];
  let tallestText = 0;
  for (const step of story.steps) {
    const text = step[story.perspective] || step.forest;
    const guessesToTry = typeof text === "function" ? possibleGuesses : [realGuess];
    for (const guess of guessesToTry) {
      story.guess = guess;
      measuringBox.innerHTML = typeof text === "function" ? text() : text;
      tallestText = Math.max(tallestText, measuringBox.offsetHeight);
    }
  }
  story.guess = realGuess;
  measuringBox.remove();

  // Keep the whole card as tall as it would be with the tallest text:
  // its height right now, minus this step's text, plus the tallest text.
  // style.css then centers the heading + text in that space, with Prev / Next at the bottom.
  card.style.minHeight = `${card.offsetHeight - textElement.offsetHeight + tallestText}px`;
}

// Re-measure and re-place everything (after a resize, a perspective switch, or fonts loading)
function refreshLayout() {
  if (story.steps.length === 0) return;
  reserveNoteCardHeight();
  layoutGrid();
  positionTapHints();
  const step = story.steps[story.currentStep];
  renderAnnotation(step);
  if (step.panel === "timeline" || step.panel === "world") renderPanel(step);
}

// Scene area not covered by the note card
function measureUsableArea() {
  const stageBox = byId("stage").getBoundingClientRect();
  const cardBox = byId("noteCard").getBoundingClientRect();
  const topbarHeight = 56;
  const cardIsOnTheLeft = cardBox.width < stageBox.width * 0.6;

  if (cardIsOnTheLeft) {
    const left = cardBox.right + 20;
    return { left, top: topbarHeight + 10, width: stageBox.width - left - 20, height: stageBox.height - topbarHeight - 50 };
  }
  // Mobile: card is at the bottom, so use the space above it
  return { left: 10, top: topbarHeight + 4, width: stageBox.width - 20, height: cardBox.top - topbarHeight - 14 };
}

// Below 780px wide, put the scale key ("1 tree = …") just above the note card, centered on it.
// The card's height depends on the step text, so CSS can't know where its top is.
// Returns how much height the forest should give up so it doesn't touch the key.
function positionScaleKey() {
  const scaleKey = byId("scaleKey");
  if (!isScaleKeyAboveCard()) {
    // back to the bottom-right corner from style.css
    scaleKey.style.bottom = "";
    scaleKey.style.left = "";
    return 0;
  }
  const stageBottom = byId("stage").getBoundingClientRect().bottom;
  const cardBox = byId("noteCard").getBoundingClientRect();
  // The card's tape sticks out 12px above the card; clear it by 4px more: 12 + 4 = 16px
  const gapAboveCard = 16;
  scaleKey.style.bottom = `${stageBottom - cardBox.top + gapAboveCard}px`;
  // The card's middle; style.css shifts the key back by half its own width to center it
  scaleKey.style.left = `${cardBox.left + cardBox.width / 2}px`;

  // 761–779px wide: the card is on the left, so the key above it is out of the forest's way
  if (!isCardBelowPicture()) return 0;

  // Card under the picture: the scene area already stops 14px above the card (see measureUsableArea).
  // The key takes up 16px gap + its height, and we want 6px between it and the forest,
  // so the forest needs to stop (16 + key height + 6) - 14 = key height + 8px higher.
  return scaleKey.offsetHeight + 8;
}

// Position every cell on the isometric grid
function layoutGrid() {
  const area = measureUsableArea();
  story.usableArea = area;
  const size = SETTINGS.gridSize;

  // The forest leaves room for the scale key on phones.
  // (Panels still use the whole area: the key is hidden whenever a panel shows.)
  const gridArea = { ...area, height: area.height - positionScaleKey() };

  // Tiles are 2:1 diamonds. Grid = size x tileWidth wide, size x tileWidth / 2 tall,
  // plus ~1.5 tile widths above the back row for the trees.
  const treeRoom = 1.5;
  const tileWidth = Math.min(gridArea.width / (size + 0.5), gridArea.height / (size / 2 + treeRoom + 0.4));
  const tileHeight = tileWidth / 2;
  const cellHeight = tileWidth * 1.9;                  // tile + tree
  const gridHeight = size * tileHeight + treeRoom * tileWidth;
  const originX = gridArea.left + gridArea.width / 2;
  const originY = gridArea.top + (gridArea.height - gridHeight) / 2 + treeRoom * tileWidth;

  for (const cell of story.cells) {
    // diamond center
    const centerX = originX + (cell.column - cell.row) * (tileWidth / 2);
    const centerY = originY + (cell.column + cell.row + 1) * (tileHeight / 2);
    // diamond center is 0.37 tile widths above the bottom of the tile image
    const diamondFromBottom = tileWidth * 0.37;

    const style = cell.element.style;
    style.width = `${tileWidth}px`;
    style.height = `${cellHeight}px`;
    style.left = `${centerX - tileWidth / 2}px`;
    style.top = `${centerY - (cellHeight - diamondFromBottom)}px`;
    style.zIndex = cell.row + cell.column;              // painter's order: front rows on top

    const tree = cell.element.querySelector(".tree");
    tree.style.bottom = `${diamondFromBottom - tileWidth * 0.06}px`;
    cell.element.querySelector(".replacement").style.bottom = `${diamondFromBottom - tileWidth * 0.1}px`;
    cell.element.querySelector(".share-stump").style.bottom = `${diamondFromBottom - tileWidth * 0.1}px`;

    cell.centerX = centerX;
    cell.centerY = centerY;
    cell.treeTopY = centerY - tileWidth * 1.15;
  }

  // zoom from the center of the scene area
  byId("gridLayer").style.transformOrigin = `${gridArea.left + gridArea.width / 2}px ${gridArea.top + gridArea.height / 2}px`;
  positionPanel();
}

// Rendering a step
function goToStep(stepIndex) {
  const lastStep = story.steps.length - 1;
  stepIndex = Math.max(0, Math.min(lastStep, stepIndex));
  const isNewStep = stepIndex !== story.currentStep;
  story.currentStep = stepIndex;
  const step = story.steps[stepIndex];

  renderText(step, isNewStep);
  renderSky(step);
  renderGrid(step);
  renderPanel(step);

  byId("stepCounter").textContent = `${stepIndex + 1} / ${story.steps.length}`;
  byId("prevButton").disabled = stepIndex === 0;
  byId("nextButton").disabled = stepIndex === lastStep;
  byId("restartButton").disabled = stepIndex === 0;
  byId("nextButton").classList.remove("is-nudging");
  // Scale key only applies when the grid shows Amazon loss (hidden on panels and the share step)
  byId("scaleKey").classList.toggle("is-hidden", Boolean(step.panel) || Boolean(step.shareMode));
  updateProgress();

  // Save progress once the intro is dismissed
  if (byId("intro").classList.contains("is-hidden")) {
    saveToBrowser("forest-step", String(stepIndex));
    if (isNewStep) countNavigation();
  }
}

// Hide the navigation hint after three steps
function countNavigation() {
  story.navigationCount += 1;
  if (story.navigationCount >= 3) {
    byId("noteCard").querySelector(".nav-hint").classList.add("is-learned");
    saveToBrowser("forest-nav-learned", "yes");
  }
}

function renderText(step, animate = true) {
  const textElement = byId("stepText");
  const textForPerspective = step[story.perspective] || step.forest;
  byId("kicker").textContent = step.kicker;
  textElement.innerHTML = typeof textForPerspective === "function" ? textForPerspective() : textForPerspective;
  if (animate) {
    textElement.classList.remove("is-changing");
    void textElement.offsetWidth; // reflow to restart the animation
    textElement.classList.add("is-changing");
  }
}

function renderSky(step) {
  byId("sky").dataset.sky = step.sky || "day";
  const birds = byId("birds");
  birds.classList.remove("is-fleeing");
  if (step.birds) {
    void birds.offsetWidth;
    birds.classList.add("is-fleeing");
  }
}

function renderGrid(step) {
  const clearedGroups = new Set(step.cleared || []);
  const highlightGroups = new Set(step.highlight || []);
  const brazilTrees = Math.round(story.data.highlights.brazilShareOfWorldNetLoss2025 * 100);
  const newlyCleared = [];

  for (const cell of story.cells) {
    const classes = cell.element.classList;
    const wasCleared = classes.contains("is-cleared") || classes.contains("is-share");
    const isShare = Boolean(step.shareMode);
    const isCleared = isShare || clearedGroups.has(cell.group);

    // stagger newly cleared cells
    cell.element.style.transitionDelay = isCleared && !wasCleared ? `${cell.orderInGroup * 28}ms` : "0ms";

    classes.toggle("is-cleared", isCleared);
    classes.toggle("is-share", isShare);
    classes.toggle("is-brazil", isShare && cell.clearingIndex < brazilTrees); // used by renderAnnotation
    classes.toggle("is-highlight", highlightGroups.has(cell.group));
    classes.toggle("is-dim", highlightGroups.size > 0 && isCleared && !isShare && !highlightGroups.has(cell.group));

    if (isCleared && !wasCleared) newlyCleared.push(cell);
  }

  byId("grid").classList.toggle("hide-ghosts", Boolean(step.shareMode));
  byId("gridLayer").style.transform = `scale(${step.zoom || 1})`;
  byId("gridLayer").classList.toggle("is-faded", Boolean(step.panel) && step.panel !== "guess");
  byId("gridLayer").classList.toggle("is-faded-light", step.panel === "guess");
  // fade the grid further behind the denser charts
  byId("gridLayer").classList.toggle("is-faded-more", step.panel === "timeline" || step.panel === "world");

  dropLeaves(newlyCleared);
  renderAnnotation(step);
}

// Label + arrow above the highlighted cells
function renderAnnotation(step) {
  const annotation = byId("annotation");
  annotation.classList.remove("is-visible");
  if (!step.label || step.panel) return;

  const pointedCells = step.shareMode
    ? story.cells.filter((cell) => cell.element.classList.contains("is-brazil"))
    : story.cells.filter((cell) => (step.highlight || []).includes(cell.group));
  if (pointedCells.length === 0) return;

  const averageX = pointedCells.reduce((sum, cell) => sum + cell.centerX, 0) / pointedCells.length;
  const highestTop = Math.min(...pointedCells.map((cell) => cell.treeTopY));
  const area = story.usableArea;
  const labelX = Math.max(area.left + 140, Math.min(area.left + area.width - 140, averageX));
  const labelY = Math.max(area.top + 90, highestTop + 10);

  annotation.style.left = `${labelX}px`;
  annotation.style.top = `${labelY}px`;
  annotation.innerHTML = `
    <span class="annotation-label">${step.label}</span>
    ${artImage("arrow", 'class="annotation-arrow"')}`;
  // delay until the cells start changing
  setTimeout(() => annotation.classList.add("is-visible"), 350);
}

// Falling leaves for newly cleared cells
function dropLeaves(cells) {
  if (prefersReducedMotion) return;
  const leafLayer = byId("leafLayer");
  const scale = parseFloat((byId("gridLayer").style.transform.match(/scale\(([\d.]+)\)/) || [0, 1])[1]);
  cells.slice(0, 36).forEach((cell, index) => {
    for (let i = 0; i < 2; i++) {
      const leaf = document.createElement("div");
      leaf.className = "leaf";
      leaf.innerHTML = artImage("leaf");
      leaf.style.left = `${cell.centerX + (Math.random() - 0.5) * 30}px`;
      leaf.style.top = `${cell.treeTopY + 20 + Math.random() * 20}px`;
      leaf.style.setProperty("--drift-x", `${(Math.random() - 0.5) * 80}px`);
      leaf.style.setProperty("--spin", `${(Math.random() - 0.5) * 540}deg`);
      leaf.style.animationDelay = `${cell.orderInGroup * 28 + Math.random() * 200}ms`;
      if (scale !== 1) leaf.style.opacity = "0.8";
      leafLayer.appendChild(leaf);
      setTimeout(() => leaf.remove(), 2600 + cell.orderInGroup * 28);
    }
  });
}

// Panels
function positionPanel() {
  const panel = byId("panel");
  const area = story.usableArea;
  if (!area) return;
  panel.style.left = `${area.left}px`;
  panel.style.top = `${area.top}px`;
  panel.style.width = `${area.width}px`;
  panel.style.height = `${area.height}px`;
}

function renderPanel(step) {
  const panel = byId("panel");
  clearInterval(story.counterTimer);

  if (!step.panel) {
    panel.hidden = true;
    panel.innerHTML = "";
    return;
  }
  panel.hidden = false;
  positionPanel();

  if (step.panel === "guess") renderGuessPanel(panel);
  if (step.panel === "timeline") renderTimelinePanel(panel);
  if (step.panel === "world") {
    story.worldYear = step.worldYear || 2013;
    renderWorldPanel(panel);
  }
  if (step.panel === "plantation") renderPlantationPanel(panel);
  if (step.panel === "counter") renderCounterPanel(panel);
}

// Guess panel
function renderGuessPanel(panel) {
  const choices = [
    ["logging", "Logging for wood"],
    ["pasture", "Pasture for cattle"],
    ["crops", "Soy & crops"],
    ["smallFarming", "Small farms"],
    ["fire", "Wildfire"],
    ["other", "Roads & mines"],
  ];
  panel.innerHTML = `
    <p class="panel-title">What was most of it cleared for?</p>
    <div class="guess-options">
      ${choices.map(([key, label]) => `
        <button class="guess-option" data-guess="${key}">
          ${artImage(GROUP_STYLE[key].image)}<span>${label}</span>
        </button>`).join("")}
    </div>
    <p class="panel-caption" id="guessCaption">Pick one to find out.</p>`;

  panel.querySelectorAll(".guess-option").forEach((button) => {
    button.addEventListener("click", () => {
      story.guess = button.dataset.guess;
      saveToBrowser("forest-guess", story.guess);
      panel.querySelectorAll(".guess-option").forEach((other) => other.classList.toggle("is-selected", other === button));
      // short pause so the selection is visible before advancing
      setTimeout(() => goToStep(story.currentStep + 1), 300);
    });
  });
}

// Timeline panel: one column per year, blocks colored by driver
function renderTimelinePanel(panel) {
  const years = story.data.amazon.years;
  const blocksPerYear = years.map((year) => {
    const hectaresByGroup = Object.fromEntries(year.groups.map((group) => [group.key, group.hectares]));
    const totalBlocks = Math.round(year.totalHectares / SETTINGS.hectaresPerIcon);
    return { year: year.year, blocks: splitIntoWholeUnits(hectaresByGroup, totalBlocks), total: totalBlocks };
  });
  const tallest = Math.max(...blocksPerYear.map((year) => year.total));
  const area = story.usableArea;
  // Columns are 2 blocks wide. Block size is limited by the tallest column's height
  // and by fitting every column across the width.
  // On phones the gaps shrink so the blocks can stay bigger, and the bars get a smaller
  // share of the panel height so the title and legend still fit.
  const compact = isCompactScreen();
  const blocksPerRow = 2;
  const blockGap = 2;
  const columnGap = compact ? 4 : 10;
  const barsHeightShare = compact ? 0.5 : 0.62;   // share of the panel height the bars may use
  const rowsInTallest = Math.ceil(tallest / blocksPerRow);
  const sizeFromHeight = (area.height * barsHeightShare - 10) / rowsInTallest - blockGap;
  const sizeFromWidth = (area.width * 0.9 - (years.length - 1) * columnGap) / (years.length * blocksPerRow) - blockGap;
  const blockSize = Math.max(4, Math.min(22, sizeFromHeight, sizeFromWidth));

  let chipDelay = 0;
  const columns = blocksPerYear.map((year) => {
    let chips = "";
    for (const groupKey of CLEAR_ORDER) {
      for (let i = 0; i < year.blocks[groupKey]; i++) {
        chips += `<span class="chip" style="--c:${GROUP_STYLE[groupKey].color};animation-delay:${chipDelay}ms"></span>`;
        chipDelay += 6;
      }
    }
    const isFocus = year.year === story.data.amazon.focusYear;
    return `<div class="timeline-column ${isFocus ? "is-focus" : ""}">
              <div class="timeline-stack">${chips}</div>
              <span class="timeline-year">'${String(year.year).slice(2)}</span>
            </div>`;
  }).join("");

  const legend = CLEAR_ORDER.map((key) =>
    `<span class="legend-item"><span class="legend-swatch" style="--c:${GROUP_STYLE[key].color}"></span>${story.groups[key].label}</span>`
  ).join("");

  panel.innerHTML = `
    <p class="panel-title">Yearly Forest loss in the Brazilian Amazon</p>
    <div class="timeline" style="height:${barsHeightShare * 100}%; --block:${blockSize}px; --block-gap:${blockGap}px; --column-gap:${columnGap}px">${columns}</div>
    <div class="legend">${legend}</div>`;
}

// World panel: losses as stumps (left), gains as trees (right)
function renderWorldPanel(panel) {
  const forestChange = story.data.forestChange;
  const year = story.worldYear;
  const key = `change${year}`;

  // 13 countries with the largest change in either period
  const countries = [...forestChange.featuredCountries]
    .sort((a, b) => Math.max(Math.abs(b.change2013), Math.abs(b.change2025)) - Math.max(Math.abs(a.change2013), Math.abs(a.change2025)))
    .slice(0, 13)
    .sort((a, b) => a[key] - b[key]);

  const perIcon = SETTINGS.worldHectaresPerIcon;
  const maxIcons = Math.max(...countries.map((country) => Math.max(Math.abs(country.change2013), Math.abs(country.change2025)))) / perIcon;
  const area = story.usableArea;
  // Sizes that match .world-row / .world-rows in style.css (phones use the smaller ones)
  const compact = isCompactScreen();
  const nameColumnWidth = compact ? 68 : 110;   // middle column with the country names
  const valueLabelWidth = compact ? 70 : 60;    // room for a label like "−1,453,000" (11px text + 4px margins on phones)
  const rowGap = compact ? 2 : 7;               // space between rows
  const otherContentHeight = compact ? 120 : 170; // year buttons + axis labels + caption
  const smallestIcon = compact ? 8 : 10;
  // longest row must fit in half the chart width, minus the name column and value label
  const rowsWidth = Math.min(1100, area.width);
  const halfWidth = (rowsWidth - nameColumnWidth) / 2 - valueLabelWidth;
  // icons overlap (65% advance each)
  const iconSize = Math.max(smallestIcon, Math.min(40, halfWidth / (maxIcons * 0.65), (area.height - otherContentHeight) / countries.length - rowGap));

  const rows = countries.map((country, rowIndex) => {
    const change = country[key];
    const icons = Math.round(Math.abs(change) / perIcon);
    let iconHtml = "";
    for (let i = 0; i < icons; i++) {
      const delay = rowIndex * 30 + i * 18;
      iconHtml += change < 0
        ? `<span class="world-icon" style="animation-delay:${delay}ms">${artImage("stump")}</span>`
        : `<span class="world-icon" style="animation-delay:${delay}ms">${artImage("tree")}</span>`;
    }
    const valueLabel = `<span class="world-value">${change < 0 ? "−" : "+"}${formatNumber(Math.abs(change))}</span>`;
    return `
      <div class="world-row ${country.name === "Brazil" ? "is-brazil" : ""}">
        <div class="world-loss">${change < 0 ? valueLabel + iconHtml : ""}</div>
        <div class="world-name"><span class="world-name-text">${SHORT_COUNTRY_NAMES[country.name] || country.name}</span></div>
        <div class="world-gain">${change >= 0 ? iconHtml + valueLabel : ""}</div>
      </div>`;
  }).join("");

  panel.innerHTML = `
    <div class="year-toggle" role="group" aria-label="Choose a period">
      <button class="year-button" data-year="2013" aria-pressed="${year === 2013}">2011–15</button>
      <button class="year-button" data-year="2025" aria-pressed="${year === 2025}">2021–25</button>
    </div>
    <div class="world-axis-labels"><span>← forest lost</span><span></span><span>forest gained →</span></div>
    <div class="world-rows" style="--icon:${iconSize}px">${rows}</div>
    <p class="panel-caption">Net change per year, in hectares. Each icon = ${formatNumber(perIcon)} ha.</p>`;

  panel.querySelectorAll(".year-button").forEach((button) => {
    button.addEventListener("click", () => {
      story.worldYear = Number(button.dataset.year);
      renderWorldPanel(panel);
    });
  });
}

const SHORT_COUNTRY_NAMES = { "Democratic Republic of Congo": "DR Congo", "United States": "USA" };

// Plantation panel
function renderPlantationPanel(panel) {
  let plantationTrees = "";
  for (let i = 0; i < 16; i++) plantationTrees += artImage("plantationTree");

  panel.innerHTML = `
    <p class="panel-title">In the net numbers, these count the same</p>
    <div class="compare">
      <div class="compare-card">
        <h3>An old rainforest</h3>
        <div class="rainforest">
          ${artImage("tree", 'class="rainforest-tree"')}
          <span class="critter" style="left:6px;top:20px">${artImage("toucan")}</span>
          <span class="critter" style="right:8px;top:50px;animation-delay:-1s">${artImage("butterfly")}</span>
          <span class="critter" style="left:20px;bottom:6px;animation-delay:-0.5s">${artImage("frog")}</span>
          <span class="critter" style="right:24px;top:6px;width:28px;animation-delay:-1.6s">${artImage("bird")}</span>
        </div>
        <p class="compare-tag">+1 hectare of forest</p>
      </div>
      <div class="compare-equals">=</div>
      <div class="compare-card">
        <h3>A new plantation</h3>
        <div class="plantation">${plantationTrees}</div>
        <p class="compare-tag">+1 hectare of forest</p>
      </div>
    </div>`;
}

// Counter panel: Brazil's net loss since the page opened
function renderCounterPanel(panel) {
  const perMinute = story.data.highlights.brazilHectaresLostPerMinute2025;
  const minutesPerCampus = SETTINGS.campusHectares / perMinute;

  panel.innerHTML = `
    <div class="counter-card">
    <div class="counter-number" id="counterNumber">0.0</div>
    <p class="counter-unit">hectares of net forest loss in Brazil since you opened this page</p>
    <div class="counter-facts">
      <div class="counter-fact"><b id="counterFields">0</b>soccer fields</div>
      <div class="counter-fact"><b>~${Math.round(minutesPerCampus)} min</b>to lose a forest the size of the Tufts campus</div>
    </div>
    <p class="panel-caption">Based on Brazil's average yearly rate in 2021–2025.</p>
    <p class="panel-caption">Net loss = forest lost minus forest regrown.</p>
    </div>`;

  const update = () => {
    const minutesOpen = (Date.now() - story.openedAt) / 60000;
    const hectares = minutesOpen * perMinute;
    byId("counterNumber").textContent = hectares.toFixed(1);
    byId("counterFields").textContent = formatNumber(hectares / SETTINGS.soccerFieldHectares);
  };
  update();
  story.counterTimer = setInterval(update, 100);
}

// Sky
function buildSky() {
  const clouds = byId("clouds");
  [[8, 0, 70], [11, -30, 95], [4, -55, 120]].forEach(([top, delay, duration]) => {
    const cloud = document.createElement("div");
    cloud.className = "cloud";
    cloud.style.top = `${top}%`;
    cloud.style.animationDuration = `${duration}s`;
    cloud.style.animationDelay = `${delay}s`;
    cloud.innerHTML = artImage("cloud");
    clouds.appendChild(cloud);
  });

  const birds = byId("birds");
  for (let i = 0; i < 7; i++) {
    const bird = document.createElement("div");
    bird.className = "bird";
    bird.style.left = `${45 + Math.random() * 35}%`;
    bird.style.top = `${40 + Math.random() * 25}%`;
    bird.style.animationDelay = `${i * 0.12}s`;
    bird.style.setProperty("--fly-x", `${(Math.random() - 0.3) * 300}px`);
    bird.innerHTML = artImage("bird");
    birds.appendChild(bird);
  }
}

// Line boil: cycle the turbulence seed. The grid uses a slower, gentler filter.
function startWobble() {
  if (!SETTINGS.useWobble || prefersReducedMotion) return;
  byId("grid").classList.add("boil");

  const smallDrawingsNoise = byId("wobble-noise");     // small drawings
  const forestNoise = byId("wobble-soft-noise");       // grid
  let smallSeed = 1;
  let forestSeed = 1;

  setInterval(() => {
    smallSeed = (smallSeed % 3) + 1;
    smallDrawingsNoise.setAttribute("seed", smallSeed);
  }, 150);

  setInterval(() => {
    forestSeed = (forestSeed % 3) + 1;
    forestNoise.setAttribute("seed", forestSeed);
  }, SETTINGS.forestWobbleSpeed);
}

// Progress leaves (each jumps to its step)
function buildProgress() {
  byId("progress").innerHTML = story.steps.map((step, index) => `
    <button class="progress-step" data-step="${index}" data-label="${index + 1}. ${step.kicker}"
            aria-label="Step ${index + 1}: ${step.kicker}">
      ${artImage("leaf", 'class="progress-leaf"')}
    </button>`).join("");

  byId("progress").addEventListener("click", (event) => {
    const stepButton = event.target.closest(".progress-step");
    if (stepButton) goToStep(Number(stepButton.dataset.step));
  });
}
function updateProgress() {
  byId("progress").querySelectorAll(".progress-step").forEach((stepButton, index) => {
    const leaf = stepButton.querySelector(".progress-leaf");
    leaf.classList.toggle("is-done", index <= story.currentStep);
    leaf.classList.toggle("is-current", index === story.currentStep);
    if (index === story.currentStep) stepButton.setAttribute("aria-current", "step");
    else stepButton.removeAttribute("aria-current");
  });
}

// Perspective, About dialog, navigation
function setPerspective(perspective) {
  story.perspective = perspective;
  saveToBrowser("forest-perspective", perspective);
  document.body.dataset.perspective = perspective;
  document.querySelectorAll(".perspective-button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.perspective === perspective));
  });
  if (story.steps.length) {
    renderText(story.steps[story.currentStep]);
    refreshLayout();   // the other perspective's text may need a taller card on phones
  }
}

function fillAbout() {
  const meta = story.data.meta;
  byId("aboutContent").innerHTML = `
    ${meta.sources.map((source) => `
      <p><b>${source.name}</b> (${source.years})<br>${source.publisher}.<br>${source.measures}<br>
      <a href="${source.url}" target="_blank" rel="noopener">${source.url}</a></p>`).join("")}
    <h3>Notes</h3>
    <ul>${meta.notes.map((note) => `<li>${note}</li>`).join("")}</ul>
    <p>Units: ${meta.units}. Comparisons to Boston, soccer fields and the Tufts campus are approximate.</p>`;
}

// About dialog: focus management and Tab trap
function openAbout() {
  story.focusBeforeAbout = document.activeElement;
  byId("about").hidden = false;
  byId("aboutClose").focus();
}
function closeAbout() {
  if (byId("about").hidden) return;
  byId("about").hidden = true;
  if (story.focusBeforeAbout) story.focusBeforeAbout.focus();
}
function keepFocusInAbout(event) {
  if (event.key !== "Tab") return;
  const focusable = byId("about").querySelectorAll("button, a[href]");
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

// Tap / swipe navigation
// Left 25% of the scene goes back; the rest goes forward.
function isInBackZone(clientX) {
  const area = story.usableArea;
  return clientX < area.left + area.width * 0.25;
}

// Hover hints (desktop)
function updateTapHints(event) {
  const back = byId("tapHintBack");
  const next = byId("tapHintNext");
  const overPanel = !byId("panel").hidden && event && event.target.closest(".panel");
  const showBack = event && !overPanel && isInBackZone(event.clientX) && story.currentStep > 0;
  const showNext = event && !overPanel && !isInBackZone(event.clientX) && story.currentStep < story.steps.length - 1;
  back.classList.toggle("is-visible", Boolean(showBack));
  next.classList.toggle("is-visible", Boolean(showNext));
}

function positionTapHints() {
  const area = story.usableArea;
  const middle = area.top + area.height / 2;
  Object.assign(byId("tapHintBack").style, { left: `${area.left}px`, top: `${middle}px` });
  Object.assign(byId("tapHintNext").style, { left: `${area.left + area.width - 44}px`, top: `${middle}px` });
}

function bindEvents() {
  byId("nextButton").addEventListener("click", () => goToStep(story.currentStep + 1));
  byId("prevButton").addEventListener("click", () => goToStep(story.currentStep - 1));

  // Clicks inside an open panel are ignored
  const stage = byId("stage");
  stage.addEventListener("click", (event) => {
    if (story.ignoreNextClick) { story.ignoreNextClick = false; return; }
    if (event.target.closest(".panel") && !byId("panel").hidden) return;
    goToStep(story.currentStep + (isInBackZone(event.clientX) ? -1 : 1));
  });
  stage.addEventListener("mousemove", updateTapHints);
  stage.addEventListener("mouseleave", () => updateTapHints(null));

  // Horizontal swipe
  stage.addEventListener("touchstart", (event) => {
    const touch = event.touches[0];
    story.swipeStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  stage.addEventListener("touchend", (event) => {
    if (!story.swipeStart) return;
    const touch = event.changedTouches[0];
    const distanceX = touch.clientX - story.swipeStart.x;
    const distanceY = touch.clientY - story.swipeStart.y;
    story.swipeStart = null;
    if (Math.abs(distanceX) > 50 && Math.abs(distanceX) > Math.abs(distanceY) * 1.5) {
      story.ignoreNextClick = true;   // suppress the click that follows a swipe
      setTimeout(() => { story.ignoreNextClick = false; }, 400);
      goToStep(story.currentStep + (distanceX < 0 ? 1 : -1));
    }
  });

  // Arrows / PageUp / PageDown step, Home / End jump. Space advances unless a control has focus.
  document.addEventListener("keydown", (event) => {
    if (!byId("about").hidden) {
      if (event.key === "Escape") closeAbout();
      keepFocusInAbout(event);
      return;
    }
    if (!byId("intro").classList.contains("is-hidden")) return;
    const focusedOnAControl = event.target.closest && event.target.closest("button, a, input, select, textarea");

    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); goToStep(story.currentStep + 1); }
    if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); goToStep(story.currentStep - 1); }
    if (event.key === "Home") { event.preventDefault(); goToStep(0); }
    if (event.key === "End") { event.preventDefault(); goToStep(story.steps.length - 1); }
    if (event.key === " " && !focusedOnAControl) { event.preventDefault(); goToStep(story.currentStep + 1); }
  });

  document.querySelectorAll(".perspective-button").forEach((button) =>
    button.addEventListener("click", () => setPerspective(button.dataset.perspective))
  );

  document.querySelectorAll(".intro-choice").forEach((button) =>
    button.addEventListener("click", () => {
      if (!story.data) return;
      setPerspective(button.dataset.perspective);
      byId("intro").classList.add("is-hidden");
      goToStep(0);
      byId("nextButton").focus();
    })
  );

  // Resume button
  byId("introContinue").addEventListener("click", () => {
    byId("intro").classList.add("is-hidden");
    goToStep(Number(byId("introContinue").dataset.step));
    byId("nextButton").focus();
  });

  // Inline buttons in the step text
  byId("stepText").addEventListener("click", (event) => {
    const action = event.target.dataset.action;
    if (action === "restart") goToStep(0);
    if (action === "about") openAbout();
  });

  byId("aboutButton").addEventListener("click", openAbout);
  byId("restartButton").addEventListener("click", () => goToStep(0));
  byId("aboutClose").addEventListener("click", closeAbout);
  byId("about").addEventListener("click", (event) => { if (event.target === byId("about")) closeAbout(); });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refreshLayout, 150);
  });

  // Text gets a little taller once the web fonts arrive, so measure again then
  if (document.fonts) document.fonts.ready.then(refreshLayout);
}

// Init
async function start() {
  loadPageImages();
  setPerspective(story.perspective);

  try {
    const response = await fetch(SETTINGS.dataFile);
    story.data = await response.json();
  } catch (error) {
    const message = byId("introError");
    message.hidden = false;
    byId("introLoading").hidden = true;
    message.textContent = "Couldn't load data.json. Open this folder with a local server (for example, VS Code's Live Server) instead of double-clicking index.html.";
    return;
  }

  for (const group of story.data.amazon.focus.groups) story.groups[group.key] = group;
  story.steps = buildSteps();
  byId("scaleKeyText").textContent = `1 tree = ${formatNumber(story.data.amazon.focus.hectaresPerTree)} hectares of forest`;

  buildSky();
  buildGrid();
  buildProgress();
  fillAbout();
  bindEvents();
  reserveNoteCardHeight();
  layoutGrid();
  positionTapHints();
  startWobble();
  if (readFromBrowser("forest-nav-learned") === "yes") {
    byId("noteCard").querySelector(".nav-hint").classList.add("is-learned");
  }

  // enable the intro choices
  document.querySelectorAll(".intro-choice").forEach((button) => { button.disabled = false; });
  byId("introChoices").setAttribute("aria-busy", "false");
  byId("introLoading").hidden = true;

  // offer to resume from the saved step
  const savedStep = Number(readFromBrowser("forest-step"));
  if (savedStep > 0 && savedStep < story.steps.length - 1) {
    const continueButton = byId("introContinue");
    continueButton.dataset.step = savedStep;
    continueButton.textContent = `Continue where you left off: Step ${savedStep + 1}, ${story.steps[savedStep].kicker} →`;
    continueButton.hidden = false;
  }

  // Dev shortcut: index.html#step=5 skips the intro and opens step 5
  const jumpTo = location.hash.match(/step=(\d+)/);
  if (jumpTo) {
    byId("intro").classList.add("is-hidden");
    goToStep(Number(jumpTo[1]) - 1);
  } else {
    goToStep(0);
  }
}

start();