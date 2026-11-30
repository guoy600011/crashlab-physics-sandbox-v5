// CrashLab — shared constants: the field, the physics clock, the materials,
// the toolbar's tools and the scene list with each scene's one-line brief.

export const FIELD_W = 1280;
export const FIELD_H = 800;
export const GROUND_Y = 736;

export const STEP = 1 / 60;      // fixed timestep, seconds
export const GRAVITY = 1500;     // px / s^2
export const SUBSTEPS = 2;       // solver substeps per step
export const ITERATIONS = 7;     // solver iterations per substep

// Masses are density * area / MASS_SCALE. The scale is what makes the spring
// stiffnesses in the scene designs (cables 260, deck bolts 400, suspension
// 95/60) behave: a steel wrecking ball ends up near mass 5, a deck plank
// near 1.9, a car wheel near 0.7.
export const MASS_SCALE = 2000;

// density, friction, restitution, fill, edge
export const MATERIALS = {
  wood:   { density: 1.0, friction: 0.55, restitution: 0.08, fill: '#c98d4b', edge: '#8a5a24' },
  steel:  { density: 2.6, friction: 0.35, restitution: 0.22, fill: '#9fb2c8', edge: '#5d7189' },
  rubber: { density: 0.8, friction: 0.90, restitution: 0.78, fill: '#e5534b', edge: '#9c2f28' },
  glass:  { density: 0.7, friction: 0.25, restitution: 0.12, fill: '#a8d8ea', edge: '#5e93ab' },
  stone:  { density: 2.0, friction: 0.80, restitution: 0.05, fill: '#8d99ae', edge: '#596274' },
};

// The ground plane and the field walls, as a contact material.
export const GROUND_MATERIAL = { friction: 0.95, restitution: 0.25 };

export const TOOLS = [
  { id: 'move',   label: 'Move' },
  { id: 'crate',  label: 'Crate' },
  { id: 'plank',  label: 'Plank' },
  { id: 'ball',   label: 'Ball' },
  { id: 'wheel',  label: 'Wheel' },
  { id: 'spring', label: 'Spring' },
  { id: 'bomb',   label: 'Bomb' },
  { id: 'erase',  label: 'Erase' },
];

// What each spawn tool drops, and in which material.
export const SPAWNS = {
  crate: { kind: 'box',    w: 46,  h: 46, material: 'wood' },
  plank: { kind: 'box',    w: 150, h: 16, material: 'wood' },
  ball:  { kind: 'circle', r: 22,         material: 'rubber' },
  wheel: { kind: 'circle', r: 26,         material: 'rubber' },
};

export const SCENES = [
  { id: 'tower',   label: 'Tower',    banner: 'Wrecking tower: drag the steel ball back and let go — or drop a bomb on it' },
  { id: 'bridge',  label: 'Bridge',   banner: 'Bridge run: the car drives itself — will the bridge hold?' },
  { id: 'domino',  label: 'Dominoes', banner: 'Domino run: nudge the first one — or roll the ball' },
  { id: 'pyramid', label: 'Pyramid',  banner: 'Pyramid & rain: erase a stone post and the sky falls in' },
  { id: 'empty',   label: 'Empty',    banner: 'Empty yard: pick a part and click to drop it' },
];

export function sceneBanner(id) {
  const s = SCENES.find((sc) => sc.id === id);
  return s ? s.banner : '';
}
