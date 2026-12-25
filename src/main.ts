import * as THREE from 'three';
import { Sound } from './audio';
import { Game } from './game/loop';
import { newFrame, pressFrame } from './game/timeline';
import { vibrate } from './haptics';
import { Hints } from './hints';
import { Input } from './input';
import { resultsByShare } from './sim/press';
import { skyOf } from './sim/sky';
import { starterLayers } from './sim/starter';
import { TUNING } from './tuning';
import { CameraRig } from './view/camera';
import { CordView } from './view/cord';
import { JarView } from './view/jars';
import { ParticleView } from './view/particles';
import { PlantView } from './view/plants';
import { SkyView } from './view/sky';
import { SunView } from './view/sun';
import { TopView } from './view/top';
import { TowerView } from './view/tower';

const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
const fixed = debug ? params.get('seed') : null;
const seed = (fixed !== null ? Number(fixed) : Date.now()) >>> 0;

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const C = TUNING.colours;
const K = TUNING.look;
const scene = new THREE.Scene();
const light = new THREE.DirectionalLight(C.sunLight, K.sunStrength);
light.castShadow = true;
light.shadow.mapSize.set(K.shadowMap, K.shadowMap);
light.shadow.normalBias = 0.12;
light.shadow.bias = -0.0006;
light.shadow.radius = 3;
const box = light.shadow.camera;
box.left = box.bottom = -18;
box.right = box.top = 18;
box.near = 5;
box.far = 75;
const fill = new THREE.HemisphereLight(C.skyFill, C.groundFill, K.skyStrength);
const dayLight = new THREE.Color(C.sunLight);
const duskLight = new THREE.Color(C.duskLight);
const dayFrom = new THREE.Vector3().fromArray(K.sunFrom);
const duskFrom = new THREE.Vector3().fromArray(K.duskSunFrom);

const rig = new CameraRig();
const sky = new SkyView();
const sunView = new SunView();
const island = new THREE.Group();
/** Everything lying on the clay: it goes flat as one piece. */
const pile = new THREE.Group();
const top = new TopView();
const tower = new TowerView(sky);
const particles = new ParticleView();
const plants = new PlantView();
pile.add(top.group, plants.group, particles.pile);
island.add(tower.group, pile, particles.group);
scene.add(sky.mesh, light, fill, island, sunView.group);
for (const l of starterLayers(K.towerLayers)) tower.add(l);

const sound = new Sound();
const S = TUNING.slam;
const now = newFrame();
/** Height of clay and piles when the cord was let go. */
let full = 0;
/** The camera and light at the end of the Press, to come back from. */
let leaveSwing = 0;
let leavePride = 0;
let leaveDusk = 0;
let leaveClear = 0;
/** Blobs already heard landing today. */
let plopped = 0;
let lastPull = 0;

const game = new Game(seed, {
  armed() {
    leaveClear = 0;
    sound.click();
    vibrate(TUNING.cord.clickVibrateMs);
  },
  press() {
    document.body.classList.add('pressing'); // nothing in front of the show
    input.release();
    sound.press(resultsByShare(game.current!.results), S.slamEnd / 1000, S.revealStart / 1000);
    full = K.bedThickness + game.day.grid.pile.reduce((a, b) => Math.max(a, b), 0) * TUNING.grid.cellHeight;
    tower.preview(game.current!);
  },
  impact: () => vibrate(S.vibrateMs),
  burst: () => particles.burst(-K.bedThickness + S.squashTo / 2),
  newDay() {
    document.body.classList.remove('pressing');
    leaveSwing = now.swing;
    leavePride = now.pride;
    leaveDusk = 1;
    leaveClear = now.clear;
    tower.add(game.layers[game.layers.length - 1]!);
    sky.setDay(skyOf(game.day.seed));
    sound.newDay();
    plopped = 0;
    top.reset();
    plants.reset();
    particles.reset();
  },
});
const jars = new JarView(document.querySelector('#jars')!);
const input = new Input(canvas, rig, top, jars, game);
const cord = new CordView(document.querySelector('#cord')!, game);
const hints = new Hints(document.querySelector('#finger')!, game, input, cord, jars);
sky.setDay(skyOf(seed));

const mute = document.querySelector<HTMLButtonElement>('#mute')!;
mute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  mute.setAttribute('aria-pressed', String(sound.muted));
  mute.blur(); // or Space would press it again
});
const heightAt = top.heightAt.bind(top);

for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, () => sound.unlock(), true);

function resize(): void {
  renderer.setPixelRatio(Math.min(TUNING.camera.maxPixelRatio, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  rig.resize(window.innerWidth, window.innerHeight, document.querySelector<HTMLElement>('#safe')!.offsetHeight);
}
window.addEventListener('resize', resize);
resize();

const stepTime = 1 / TUNING.grid.stepsPerSecond;
let last = -1;
let time = 0;
let backlog = 0;

function frame(at: number): void {
  requestAnimationFrame(frame);
  // The first frame after a pause counts as one ordinary frame, so nothing jumps.
  const dt = last < 0 ? 1 / 60 : Math.min(0.1, (at - last) / 1000);
  last = at;

  cord.update(dt);
  game.update(dt * 1000);
  const { day } = game;
  const f = game.pressing ? pressFrame(game.clock, full, now) : null;
  const move = f?.frozen || game.held ? 0 : dt; // the Freeze stops everything that moves
  time += move;

  hints.update(dt);
  input.update(dt);
  let alpha = 1;
  if (!f) {
    backlog += dt;
    for (let n = 0; backlog >= stepTime && n < TUNING.grid.maxStepsPerFrame; n++) {
      day.advance();
      backlog -= stepTime;
    }
    if (backlog >= stepTime) backlog = 0;
    alpha = backlog / stepTime;
    for (; plopped < day.landed; plopped++) sound.plop(day.blobs[plopped]!.type);
  }
  sound.pour(f ? 0 : day.pouring);
  sound.creak(game.pull, f || dt === 0 ? 0 : (game.pull - lastPull) / dt);
  lastPull = game.pull;

  // How far the camera and light still are from the ordinary view.
  const back = Math.min(1, game.dayTime / TUNING.day.cameraReturnMs);
  const away = 1 - back * back * (3 - 2 * back);
  const dusk = f ? 1 : Math.max(game.pull, leaveDusk * away);
  const dim = f ? f.light : 1;

  // Heights: the clay bed, and what lies on it.
  let bed: number = K.bedThickness;
  let scale = 1;
  let squash = 0;
  let wide = 1;
  if (f) {
    squash = f.squash;
    wide = 1 + f.bulge;
    // Bed and pile share the total thickness; the pile gives way completely.
    const pileHeight = full - K.bedThickness;
    const stretch = f.thickness > full ? f.thickness / full : 1 + S.stretch;
    scale = Math.max(0.004, stretch * (1 - squash));
    bed = squash > 0 ? f.thickness - pileHeight * stretch * (1 - squash) : K.bedThickness * stretch;
  } else {
    // Dough rising: the clay puffs up past full height and settles.
    const t = Math.min(1, game.dayTime / TUNING.day.puffMs);
    bed *= t >= 1 ? 1 : Math.max(0.01, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
  }
  const lift = !f && game.layers.length ? K.layerThickness * away : 0;
  tower.update(bed, squash, wide, lift, input.turn, f);
  pile.position.y = -K.bedThickness + lift + bed + 0.01;
  pile.scale.set(wide, scale, wide);

  const tremble = game.armed ? TUNING.cord.tremble : 0;
  island.position.set(tremble * Math.sin(time * 71), tremble * Math.sin(time * 97), 0);
  island.rotation.y = input.turn;

  top.update(day.grid, move, time);
  particles.update(day, alpha, move, heightAt);
  plants.update(day.grid, time, heightAt, squash);
  sky.update(time, window.innerWidth / window.innerHeight, dusk, f ? 0 : leaveDusk * away, dim);

  // After the slam the light clears while the sky stays at sunset, so colours can be read.
  const tint = dusk * (1 - S.clearLight * (f ? f.clear : leaveClear));
  light.position.lerpVectors(dayFrom, duskFrom, tint);
  light.color.lerpColors(dayLight, duskLight, tint);
  light.intensity = K.sunStrength * dim;
  fill.intensity = K.skyStrength * dim;
  if (f) rig.pose(f.swing, f.pride, f.shakeX, f.shakeY);
  else rig.pose(leaveSwing * away, leavePride * away, 0, 0);
  const rise = game.layers.length ? back : 1;
  sunView.update(rig.sunHigh, rig.sunSize, f ? 1 : game.pull, -K.bedThickness + (f ? f.thickness : 0), rise, f, rig.camera);

  jars.update(day.jars, day.pouring, time, dt);
  renderer.render(scene, rig.camera);
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => {
  last = -1;
  if (document.hidden) {
    input.release();
    cord.cancel();
    sound.pause();
  } else {
    sound.resume();
  }
});

if (debug) void import('./debug').then((m) => m.installDebug(game, now, renderer));
