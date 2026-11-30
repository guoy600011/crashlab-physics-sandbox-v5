// The screenshot scenes behind ?shot=cover|bridge|build|domino. Each one loads a
// real scene and plays the physics forward a fixed number of fixed steps, so the
// frame is a moment the game itself reaches — the ball mid-swing, the tower coming
// down, the car on the sagging bridge, the dominoes falling in a wave — and the
// same seed always gives the same frame.

import { STEP } from './config.js';

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP);
}

/**
 * Stage the named scene in `world` and return the renderer's extras for it (the
 * build scene shows a plank being aimed, so it hands back a ghost). `at` is an
 * optional time override in seconds (the ?t= query parameter), used to sweep
 * for the most dramatic frame; the defaults below are the picked frames.
 */
export function stageShot(name, world, at = null) {
  if (name === 'bridge') {
    world.reset('bridge');
    run(world, at ?? 5.0);
    return {};
  }
  if (name === 'build') {
    world.reset('tower');
    run(world, at ?? 0.3);
    // A plank mid-placement against the tower's flank: the ghost the Plank tool shows.
    return { ghost: { x: 668, y: 330, w: 200, h: 16, angle: -0.62 } };
  }
  if (name === 'domino') {
    world.reset('domino');
    run(world, at ?? 2.6);
    return {};
  }
  // cover: the wrecking ball has swung through and the tower is coming down.
  world.reset('tower');
  run(world, at ?? 1.1);
  return {};
}
