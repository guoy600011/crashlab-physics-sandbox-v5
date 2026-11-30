// CrashLab — the screenshot stagings behind ?shot=<name>&seed=1. Each one
// builds its scene, advances the physics a fixed number of fixed steps,
// and reports the toolbar state to draw (the build shot also names a
// placement ghost). Deterministic: the same seed gives the same frame.

export const SHOTS = {
  // Timings re-picked for v5 from a rendered frame sweep (the spec allows
  // retuning the step counts when a frame misses its moment): the cover
  // catches the tower mid-collapse at 1.9 s — planks tumbling, the loose
  // ball flying off — where 1.5 s was only first contact and 2.2 s is
  // already a settled pile. The bridge holds in this build, so 2.8 s puts
  // the car mid-span over the middle pillar. The domino run fires two
  // waves; 3.0 s catches the second wave mid-fall with the ball still
  // riding a tipping domino, where 3.5 s is aftermath.
  cover:  { scene: 'tower', seconds: 1.9 },
  bridge: { scene: 'bridge', seconds: 2.8 },
  build:  {
    scene: 'tower',
    seconds: 0.3,
    tool: 'plank',
    ghost: { x: 668, y: 330, w: 200, h: 16, angle: -0.62 },
  },
  domino: { scene: 'domino', seconds: 3.0 },
};
