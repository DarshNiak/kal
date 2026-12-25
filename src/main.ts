import * as THREE from 'three';
import { Day } from './game/loop';
import { Input } from './input';
import { TUNING } from './tuning';
import { CameraRig } from './view/camera';
import { JarView } from './view/jars';
import { ParticleView } from './view/particles';
import { PlantView } from './view/plants';
import { SkyView } from './view/sky';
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
const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight(C.sunLight, TUNING.look.sunStrength);
sun.position.fromArray(TUNING.look.sunFrom);
sun.castShadow = true;
sun.shadow.mapSize.set(TUNING.look.shadowMap, TUNING.look.shadowMap);
sun.shadow.normalBias = 0.12;
sun.shadow.bias = -0.0006;
sun.shadow.radius = 3;
const box = sun.shadow.camera;
box.left = box.bottom = -18;
box.right = box.top = 18;
box.near = 5;
box.far = 75;
scene.add(sun, new THREE.HemisphereLight(C.skyFill, C.groundFill, TUNING.look.skyStrength));

const rig = new CameraRig();
const sky = new SkyView();
const island = new THREE.Group();
const top = new TopView();
const tower = new TowerView();
const particles = new ParticleView();
const plants = new PlantView();
island.add(top.group, tower.group, particles.group, plants.group);
scene.add(sky.mesh, island);

const jars = new JarView(document.querySelector('#jars')!);
const input = new Input(canvas, rig, top, jars);
const day = new Day(seed);
const heightAt = top.heightAt.bind(top);

function resize(): void {
  renderer.setPixelRatio(Math.min(TUNING.camera.maxPixelRatio, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  rig.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

const stepTime = 1 / TUNING.grid.stepsPerSecond;
let last = -1;
let time = 0;
let backlog = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  // The first frame after a pause counts as one ordinary frame, so nothing jumps.
  const dt = last < 0 ? 1 / 60 : Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;

  input.update(day, dt);
  backlog += dt;
  for (let n = 0; backlog >= stepTime && n < TUNING.grid.maxStepsPerFrame; n++) {
    day.advance();
    backlog -= stepTime;
  }
  if (backlog >= stepTime) backlog = 0;
  const alpha = backlog / stepTime;

  // Dough rising: the clay puffs up past full height and settles.
  const t = Math.min(1, (time * 1000) / TUNING.day.puffMs);
  const puff = t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
  tower.bed.scale.y = Math.max(0.02, puff);
  top.group.position.y = -TUNING.look.bedThickness * (1 - puff);

  island.rotation.y = input.turn;
  top.update(day.grid, dt, time);
  particles.update(day, alpha, dt, heightAt);
  plants.update(day.grid, time, heightAt);
  sky.update(time, window.innerWidth / window.innerHeight);
  jars.update(day.jars, day.pouring, time, dt);
  renderer.render(scene, rig.camera);
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => {
  last = -1;
  if (document.hidden) input.release();
});

if (debug) void import('./debug').then((m) => m.installDebug(day, renderer));
