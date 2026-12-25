/** Every number that affects feel lives here, and nowhere else. */
export const TUNING = {
  grid: {
    size: 64,
    height: 32,
    radius: 30, // cells
    lip: 3, // cells
    cellWidth: 0.5, // m
    cellHeight: 0.25, // m
    stepsPerSecond: 30,
    maxStepsPerFrame: 2,
    waterReach: 4, // cells
    sproutSteps: 30,
    topMargin: 4, // no grain is added where the pile is this close to the top
  },
  sky: {
    order: [1, 2, 3, 1, 2, 3], // sand, water, seed, sand, water, seed
    angleJitter: 0.3, // share of the gap between two blobs
    minDistance: 0.35, // share of the island radius
    maxDistance: 0.8,
    minRadius: 5, // cells
    maxRadius: 7,
    gapMs: 250,
    flightSteps: 17,
    dropFrom: 38, // m
  },
  jars: {
    capacity: 4000,
    grainsPerStep: 33,
    pourWidth: 5, // cells
    flightSteps: 8, // steps between leaving the jar and landing
    /**
     * TEMPORARY, until the Press exists (M4): there is no new day yet to refill
     * the jars, so a jar that is not pouring refills by this many grains a step.
     */
    refillPerStep: 45,
  },
  press: {
    wedges: 64,
    minTotal: 25,
    present: 0.2,
    epsilon: 0.000001,
    fullTotal: 200,
  },
  day: { puffMs: 600 },
  input: {
    pourOffsetPx: 56, // the pour point sits above a finger, never above a mouse
    idleTurn: 2, // degrees a second
    keyTurn: 80, // degrees a second
    turnGlide: 3.5, // how fast a flick dies down, per second
    islandGrabMargin: 1.5, // m around the island that still counts as island
  },
  camera: {
    fov: 28,
    pitch: 50, // degrees down
    islandWidth: 0.86, // share of screen width
    maxIslandHeight: 0.7, // island width as share of screen height, for wide screens
    islandCentre: 0.45, // share of screen height
    maxPixelRatio: 2,
  },
  look: {
    bedThickness: 3, // m
    layerThickness: 2, // m
    towerLayers: 12,
    smoothPasses: 2,
    surfaceEase: 20, // how fast the drawn surface follows the grid, per second
    occlusion: 0.6,
    maxBeads: 900,
    beadsPerPourStep: 13,
    particles: 400,
    spillEvery: 2, // one particle for this many spilled grains
    gravity: 26, // m/s²
    streamHeight: 5.5, // m above the pile
    maxPlants: 400,
    plantShare: 0.6, // share of plant cells that show a plant shape
    popSpeed: 11,
    popDamping: 5.5,
    shadowMap: 1024,
    sunFrom: [-24, 27, 6], // direction of the light, m
    sunStrength: 3.1,
    skyStrength: 1.15,
  },
  colours: {
    clay: 0xd9c7b0,
    sand: 0xf0c878,
    water: 0x6fc3e6,
    seed: 0x9a6a44,
    plant: 0x6d9a50,
    skyTop: 0x8fc4dc,
    skyMiddle: 0xf4dccb,
    skyBottom: 0xfbeee0,
    sunLight: 0xffe6c4,
    skyFill: 0xdcecff,
    groundFill: 0xd8a888,
  },
};
