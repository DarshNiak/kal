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
  },
  press: {
    wedges: 64,
    minTotal: 25,
    present: 0.2,
    epsilon: 0.000001,
    fullTotal: 200,
  },
  day: { puffMs: 600, cameraReturnMs: 700 },
  cord: {
    startHeight: 0.58, // share of screen height
    travel: 0.26, // share of screen height
    resistance: 0.45,
    holdSeconds: 0.9, // Space
    springBackMs: 350,
    keepArmed: 0.93, // once full, the thumb may slip back this far and still press
    tremble: 0.06, // m. The PRD's 1 to 2 cm is a fifth of a pixel at this distance
    clickVibrateMs: 10,
  },
  /** The Press. Times in ms from letting go of the cord. */
  slam: {
    breathEnd: 140,
    slamEnd: 230,
    freezeEnd: 300,
    bounceEnd: 800,
    swingEnd: 1200,
    revealStart: 600,
    revealEnd: 1500,
    prideEnd: 2200,
    stretch: 0.06,
    dim: 0.15,
    squashTo: 1.6, // m
    finalThickness: 2, // m
    slamPower: 3, // higher starts slower and ends faster
    wobbles: 2,
    bulge: 0.045, // how much wider the clay gets when flattest
    shake: 0.4, // m
    shakeMs: 250,
    vibrateMs: 45,
    dust: 130,
    sweep: 0.55, // share of the Reveal the light takes to reach the back
    glowPeak: 2.5,
    glowNewest: 0.25,
    glowOld: 0.08,
    clearLight: 0.6, // how much of the sunset tint leaves the light, so the pattern shows its true colours
    bloomSprites: 56,
    bloomSize: 3.4, // m
    bloomLevel: 0.3,
  },
  sun: {
    sizePx: 72,
    topPx: 82, // centre, below the safe area
    hoverAt: 13, // m above the clay at full pull
    pulledScale: 1.5,
    discRadius: 16.4, // m
    discHeight: 0.5,
    discOpacity: 0.55,
  },
  sound: {
    level: 0.95,
    thumpFrom: 110,
    thumpTo: 45,
    thumpFall: 0.25, // s
    thumpTail: 0.55,
    thumpLevel: 1.1,
    thumpDrive: 2.6, // warm overtones, so a small phone speaker can play it
    burstLevel: 0.7,
    burstFilter: 420,
    burstTime: 0.13,
    clickLevel: 0.22,
    pourLevels: [0.3, 0.42, 0.5], // sand, water, seeds
    pourFade: 0.05, // s
    plopLevel: 0.5,
    plopPitches: [150, 230, 120], // Hz: sand, water, seeds
    plopSpread: 0.15,
    creakLevel: 0.8,
    creakFrom: 24, // Hz at the top of the pull
    creakTo: 62, // Hz at the bottom
    breathLevel: 0.05,
    breathTime: 0.12, // s
    noteGap: 0.09, // s
    noteLevel: 0.34,
    noteTail: 1.5, // s
    shimmerTail: 3.2, // s, opal only
    /** Clay C3, glass G4, crystal E5, fern A3, agate D4, amber E4, jade G3, opal C5. */
    notes: [130.81, 392, 659.26, 220, 293.66, 329.63, 196, 523.25],
    puffLevel: 0.3,
    puffTime: 0.6, // s
  },
  input: {
    pourOffsetPx: 56, // the pour point sits above a finger, never above a mouse
    idleTurn: 2, // degrees a second
    keyTurn: 80, // degrees a second
    turnGlide: 3.5, // how fast a flick dies down, per second
    islandGrabMargin: 1.5, // m around the island that still counts as island
  },
  hints: {
    pourAfter: 2, // s after the first blobs have landed
    cordAfter: 8, // s after the pour hint, or after the player's own first pour
    calm: 1.5, // s without a touch before a hint may start
    pourTime: 2.6, // s, from jar to end of pour
    cordTime: 2.4,
    pullTo: 0.5,
    wiggle: 7, // px
  },
  camera: {
    fov: 28,
    pitch: 50, // degrees down
    islandWidth: 0.86, // share of screen width
    maxIslandHeight: 0.7, // island width as share of screen height, for wide screens
    sidePitch: 8,
    sideZoom: 0.46, // distance as share of the view from above
    sideTarget: -2, // m, the middle of the new layer
    prideZoom: 1,
    prideTarget: -8,
    islandCentre: 0.45, // share of screen height
    maxPixelRatio: 2,
  },
  look: {
    bedThickness: 3, // m
    layerThickness: 2, // m
    edgeBulge: 0.06, // m, in and out
    towerLayers: 12, // drawn at once, and ready-made at the start
    maxLayers: 2048,
    smoothPasses: 2,
    surfaceEase: 20, // how fast the drawn surface follows the grid, per second
    occlusion: 0.6,
    maxBeads: 500,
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
    duskSunFrom: [-31, 11, 9],
    sunStrength: 3.1,
    skyStrength: 1.15,
  },
  colours: {
    clay: 0xd9c7b0,
    sand: 0xf0c878,
    water: 0x6fc3e6,
    seed: 0x9a6a44,
    plant: 0x6d9a50,
    /** Eight skies: day top, middle, bottom, then sunset top, middle, bottom. */
    skies: [
      [0x8fc4dc, 0xf4dccb, 0xfbeee0, 0x5d5c94, 0xee9a80, 0xf9cfa6], // clear morning
      [0xf2b8a0, 0xf9dcc0, 0xfdf0dc, 0x7a4a7e, 0xf08a6c, 0xfbc48e], // peach
      [0x8fd0bd, 0xe0eccb, 0xf8f5dd, 0x3f6480, 0xe8a184, 0xf6d5a2], // mint
      [0xb4a8dc, 0xecd3e2, 0xfbeeec, 0x4c4488, 0xd97f9c, 0xf6bfa8], // lavender
      [0xf0c878, 0xf9e2b4, 0xfdf3da, 0x8a4f62, 0xf2935a, 0xfccf8c], // golden
      [0xe6a3b4, 0xf7d2cc, 0xfdeee4, 0x5a3f78, 0xe57786, 0xf9bd9c], // rose
      [0x6fb6c8, 0xc9e2dc, 0xf3f3e4, 0x33507c, 0xd98c8a, 0xf4c6a4], // sea
      [0xa9bccb, 0xdedfdd, 0xf5f0e8, 0x565b80, 0xcf9490, 0xeccbb4], // pearl
    ],
    sunLight: 0xffe6c4,
    skyFill: 0xdcecff,
    groundFill: 0xd8a888,
    sun: 0xffd873,
    sunDusk: 0xff9a4d,
    dustPale: 0xe9dac6,
    duskLight: 0xffa468,
    /** Clay, glass, crystal, fern, agate, amber, jade, opal. */
    agate: [0xf5e6c8, 0xe0a94f, 0x3e9aa5],
    results: [0xd9c7b0, 0xf2d9a0, 0x9bd8f0, 0x5e8c4a, 0xe0a94f, 0xe8962e, 0x3fa796, 0xede7f6],
  },
};
