// CrashLab tuning: one place for the field, the physics constants, the materials
// and the colours. The playfield is a fixed 1280x800 logical area; the renderer
// scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 800, groundY: 736 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in px/s^2 (the field is ~13 metres across at 100 px a metre, so this feels snappy). */
export const GRAVITY = 1500;

/** Solver passes per step and substeps: more passes, steadier stacks. */
export const SOLVER = { substeps: 2, iterations: 7 };

/** What a part is made of: density (relative), grip and bounciness, and its two paint tones. */
export const MATERIALS = {
  wood: { density: 1.0, friction: 0.55, restitution: 0.08, fill: '#c98d4b', edge: '#8a5a24' },
  steel: { density: 2.6, friction: 0.35, restitution: 0.22, fill: '#9fb2c8', edge: '#5d7189' },
  rubber: { density: 0.8, friction: 0.9, restitution: 0.78, fill: '#e5534b', edge: '#9c2f28' },
  glass: { density: 0.7, friction: 0.25, restitution: 0.12, fill: '#a8d8ea', edge: '#5e93ab' },
  stone: { density: 2.0, friction: 0.8, restitution: 0.05, fill: '#8d99ae', edge: '#596274' },
};

/** The spawn tools, in toolbar order: label, and the part each one drops. */
export const TOOLS = [
  { id: 'move', label: 'Move' },
  { id: 'box', label: 'Crate' },
  { id: 'plank', label: 'Plank' },
  { id: 'ball', label: 'Ball' },
  { id: 'wheel', label: 'Wheel' },
  { id: 'spring', label: 'Spring' },
  { id: 'bomb', label: 'Bomb' },
  { id: 'erase', label: 'Erase' },
];

/** One-click scenes, in toolbar order. */
export const SCENES = [
  { id: 'tower', label: 'Tower' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'domino', label: 'Dominoes' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'empty', label: 'Empty' },
];

export const PALETTE = {
  skyTop: '#0e1a2e',
  skyBottom: '#274b73',
  hillFar: '#1d3552',
  hillNear: '#24425f',
  ground: '#3a4a3a',
  groundEdge: '#5c7a4d',
  grid: 'rgba(255,255,255,0.05)',
  text: '#eef1f5',
  muted: '#9fb0c3',
  accent: '#f5b942',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
