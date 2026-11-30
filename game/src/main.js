// CrashLab — boot and the one loop: the world advances in fixed 1/60 s
// steps whatever the display's rate, and the renderer paints what is there.
//
// ?seed=N fixes the scene constructions. ?shot=cover|bridge|build|domino
// (with &seed=1) stages that moment instead of running the loop, paints it
// once and sets window.__shotReady for the screenshotter.

import { STEP } from './config.js';
import { buildScene, createWorld, stepWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { SHOTS } from './shots.js';

const MAX_FRAME = 0.25; // longest stall the loop catches up on

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);

const ui = {
  tool: 'move',
  scene: 'tower',
  ghost: null,
  toLogical: (x, y) => renderer.toLogical(x, y),
};

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  const def = SHOTS[name] || SHOTS.cover;
  buildScene(world, def.scene, seed);
  ui.scene = def.scene;
  if (def.tool) ui.tool = def.tool;
  if (def.ghost) ui.ghost = def.ghost;
  const tOverride = parseFloat(params.get('t'));
  const seconds = Number.isFinite(tOverride) ? tOverride : def.seconds;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepWorld(world, STEP);
  renderer.draw(world, ui);
  window.__shotReady = true;
}

function runGame() {
  buildScene(world, 'tower', seed);
  ui.scene = 'tower';
  createInput(canvas, world, ui, {
    onScene(id) {
      buildScene(world, id, seed);
      ui.scene = id;
      ui.ghost = null;
      announce(`Scene: ${id}.`);
    },
  });
  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      stepWorld(world, STEP);
      accumulator -= STEP;
    }
    renderer.draw(world, ui);
  }
  announce('CrashLab physics sandbox. Pick a tool, or pick a scene to rebuild the yard.');
  requestAnimationFrame(frame);
}

if (shotName) runShot(shotName);
else runGame();
