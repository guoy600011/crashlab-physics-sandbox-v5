// CrashLab boot and the one loop: the toolbar is built from config.js (spawn tools,
// one-click scenes, and the pause / gravity / clear actions), input is read every
// frame, and the world advances in fixed 1/60 s steps. ?seed=N fixes the jitter;
// ?shot=cover|bridge|build|domino stages that scene, paints it twice and sets
// window.__shotReady for the screenshot instead of running the loop.

import { SCENES, STEP, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_GRAVITY, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

let tool = 'move';
let paused = false;

function announce(message) {
  status.textContent = message;
}

function buildToolbar() {
  const toolsBox = document.getElementById('tools');
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.textContent = t.label;
    b.dataset.tool = t.id;
    if (t.id === tool) b.classList.add('on');
    b.addEventListener('click', () => {
      tool = t.id;
      toolsBox.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      announce(`${t.label} tool`);
    });
    toolsBox.appendChild(b);
  }
  const scenesBox = document.getElementById('scenes');
  for (const s of SCENES) {
    const b = document.createElement('button');
    b.textContent = s.label;
    b.dataset.scene = s.id;
    if (s.id === 'tower') b.classList.add('on');
    b.addEventListener('click', () => {
      world.reset(s.id);
      paused = false;
      scenesBox.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      announce(world.state.banner);
    });
    scenesBox.appendChild(b);
  }
  document.getElementById('act-pause').addEventListener('click', () => { paused = !paused; announce(paused ? 'Paused' : 'Running'); });
  document.getElementById('act-gravity').addEventListener('click', () => {
    world.state.gravitySign *= -1;
    announce(world.state.gravitySign > 0 ? 'Gravity down' : 'Gravity up');
  });
  document.getElementById('act-clear').addEventListener('click', () => { world.clearDynamics(); announce('Yard cleared'); });
}

function runShot(name) {
  buildToolbar();
  // The toolbar in a screenshot shows the scene it belongs to (and the Plank tool
  // for the build scene), the way a player's screen would.
  const sceneOf = { cover: 'tower', build: 'tower', bridge: 'bridge', domino: 'domino' }[name] ?? 'tower';
  document.querySelectorAll('#scenes button').forEach((b) => b.classList.toggle('on', b.dataset.scene === sceneOf));
  if (name === 'build') {
    tool = 'plank';
    document.querySelectorAll('#tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === 'plank'));
  }
  const tParam = Number.parseFloat(params.get('t') ?? '', 10);
  const extras = stageShot(name, world, Number.isFinite(tParam) ? tParam : null);
  const ui = { ghost: extras.ghost ?? null, dragBody: null, springFrom: null };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  buildToolbar();
  const input = createInput(canvas, renderer.toField, world, () => tool, announce);
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) paused = !paused;
    if (actions & ACTION_GRAVITY) world.state.gravitySign *= -1;
    if (actions & ACTION_CLEAR) world.clearDynamics();
    if (!paused) {
      while (accumulator >= STEP) {
        world.step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, input.ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) paused = true;
  });

  world.reset('tower');
  announce(world.state.banner);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
