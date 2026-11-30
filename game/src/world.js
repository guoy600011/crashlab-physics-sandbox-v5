// CrashLab — the physics world: my own small rigid-body engine (boxes and
// circles, density-based mass, a sequential-impulse contact solver running
// 2 substeps x 7 iterations per fixed step, distance springs with anchor
// offsets, wheel motors, radial explosions) and the five deterministic
// scene builders. No drawing and no browser in here except nothing at all:
// the same seed always builds the same world and steps it the same way.

import {
  FIELD_W, GRAVITY, GROUND_MATERIAL, GROUND_Y, ITERATIONS, MASS_SCALE,
  MATERIALS, STEP, SUBSTEPS,
} from './config.js';
import { createRandom } from './random.js';

const CONTACT_MARGIN = 0.5; // contacts engage this far (px) before touching, so a
                           // stack built exactly touching is held from the first
                           // substep instead of free-falling into its supports
const SLOP = 0.5;          // penetration allowed before the solver pushes back
const BAUMGARTE = 0.3;     // fraction of overlap fed back as velocity per substep
const MAX_BIAS = 150;      // cap on that feedback velocity (px/s): deep initial
                           // overlaps (a deck end tucked into a cliff strip, a
                           // plank post poking into its plank) then resolve by
                           // easing apart, not by being launched
const REST_SPEED = 60;     // impacts slower than this (px/s) do not bounce
const MOTOR_ACCEL = 90;    // rad/s^2 a wheel motor can demand
const FLASH_LIFE = 0.35;   // seconds an explosion flash stays visible
const SLEEP_SPEED = 4;     // below this (px/s, and 0.06 rad/s) a body is settling
const SLEEP_TIME = 0.75;   // seconds of settling before a body falls asleep
const WAKE_SPEED = 12;     // an impact faster than this (px/s) wakes a sleeper; it is low because a falling domino first brushes the next one gently

let nextId = 1;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------------------------------------------------------------- bodies

function baseBody(kind, material, x, y, angle) {
  const mat = MATERIALS[material];
  return {
    id: nextId++,
    kind,                       // 'box' | 'circle'
    material,
    friction: mat.friction,
    restitution: mat.restitution,
    x, y, angle: angle || 0,
    vx: 0, vy: 0, va: 0,
    w: 0, h: 0, r: 0,
    invMass: 0, invI: 0,
    isStatic: false,
    motor: 0,                   // target angular velocity for driven wheels
    asleep: false, sleepTime: 0,
  };
}

// A sleeping body is out of the simulation until something wakes it: it
// counts as immovable, exactly like a static one. Sleeping is what lets
// towers and pyramids stand perfectly still instead of creeping under
// solver noise.
function effInvMass(b) { return b.isStatic || b.asleep ? 0 : b.invMass; }
function effInvI(b) { return b.isStatic || b.asleep ? 0 : b.invI; }
export function wakeBody(b) { b.asleep = false; b.sleepTime = 0; }
function wakeAll(world) { for (const b of world.bodies) wakeBody(b); }

function finishBody(b, density, area, inertiaFactor) {
  const mass = (density * area) / MASS_SCALE;
  b.invMass = 1 / mass;
  b.invI = 1 / (mass * inertiaFactor);
  return b;
}

export function addBox(world, material, x, y, w, h, opts = {}) {
  const b = baseBody('box', material, x, y, opts.angle || 0);
  b.w = w; b.h = h;
  if (opts.static) { b.isStatic = true; return push(world, b); }
  const density = MATERIALS[material].density;
  return push(world, finishBody(b, density, w * h, (w * w + h * h) / 12));
}

export function addCircle(world, material, x, y, r, opts = {}) {
  const b = baseBody('circle', material, x, y, 0);
  b.r = r;
  if (opts.motor) b.motor = opts.motor;
  if (opts.static) { b.isStatic = true; return push(world, b); }
  const density = MATERIALS[material].density;
  return push(world, finishBody(b, density, Math.PI * r * r, (r * r) / 2));
}

function push(world, b) {
  world.bodies.push(b);
  return b;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.springs = world.springs.filter((s) => s.a !== body && s.b !== body);
  wakeAll(world); // whatever it was holding up must be free to fall
}

// ------------------------------------------------------------- geometry

export function worldPoint(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

function localPoint(b, px, py) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const dx = px - b.x, dy = py - b.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function velocityAt(b, px, py) {
  return { x: b.vx - b.va * (py - b.y), y: b.vy + b.va * (px - b.x) };
}

export function bodyAt(world, px, py) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.kind === 'circle') {
      const dx = px - b.x, dy = py - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) return b;
    } else {
      const l = localPoint(b, px, py);
      if (Math.abs(l.x) <= b.w / 2 && Math.abs(l.y) <= b.h / 2) return b;
    }
  }
  return null;
}

// -------------------------------------------------------------- springs

// A distance spring between anchor points on two bodies. `a` may be null:
// then anchor A is the fixed world point (ax, ay) — the pointer drag uses it.
export function addSpring(world, a, b, anchorA, anchorB, stiffness, damping, restLength) {
  const pa = a ? worldPoint(a, anchorA.x, anchorA.y) : { x: anchorA.x, y: anchorA.y };
  const pb = worldPoint(b, anchorB.x, anchorB.y);
  const rest = restLength !== undefined
    ? restLength
    : Math.hypot(pb.x - pa.x, pb.y - pa.y);
  const s = { a, b, ax: anchorA.x, ay: anchorA.y, bx: anchorB.x, by: anchorB.y, k: stiffness, c: damping, rest };
  world.springs.push(s);
  return s;
}

export function removeSpring(world, s) {
  world.springs = world.springs.filter((x) => x !== s);
}

function applySpring(s, h) {
  const pa = s.a ? worldPoint(s.a, s.ax, s.ay) : { x: s.ax, y: s.ay };
  const pb = worldPoint(s.b, s.bx, s.by);
  let dx = pb.x - pa.x, dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  dx /= len; dy /= len;
  const va = s.a ? velocityAt(s.a, pa.x, pa.y) : { x: 0, y: 0 };
  const vb = velocityAt(s.b, pb.x, pb.y);
  const rvn = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  const f = s.k * (len - s.rest) + s.c * rvn;   // > 0 when stretched: pulls together
  applyForceAt(s.b, -f * dx, -f * dy, pb.x, pb.y, h);
  if (s.a) applyForceAt(s.a, f * dx, f * dy, pa.x, pa.y, h);
}

function applyForceAt(b, fx, fy, px, py, h) {
  if (b.isStatic || b.asleep) return;
  b.vx += fx * b.invMass * h;
  b.vy += fy * b.invMass * h;
  b.va += ((px - b.x) * fy - (py - b.y) * fx) * b.invI * h;
}

// ------------------------------------------------------------ explosion

export function explode(world, x, y) {
  const R = 170, POWER = 640;
  for (const b of world.bodies) {
    if (b.isStatic) continue;
    const reach = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
    let dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R + reach) continue;
    wakeBody(b);
    if (d < 1e-4) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
    const fall = clamp(1 - d / (R + reach), 0, 1);
    const dv = POWER * fall;
    b.vx += dx * dv;
    b.vy += dy * dv - 70 * fall;
    b.va += ((b.x - x) * dy - (b.y - y) * dx) * 0.006 * fall;
  }
  world.flashes.push({ x, y, age: 0 });
}

// ------------------------------------------------------------- contacts

// A contact: point (px, py), unit normal (nx, ny) pointing from a to b
// (b === null is the ground/walls, an immovable plane), penetration pen.
function contact(a, b, px, py, nx, ny, pen) {
  return { a, b, px, py, nx, ny, pen, jn: 0, jt: 0, massN: 0, massT: 0, bias: 0, mu: 0 };
}

function corners(b) {
  const hw = b.w / 2, hh = b.h / 2;
  return [
    worldPoint(b, -hw, -hh), worldPoint(b, hw, -hh),
    worldPoint(b, hw, hh), worldPoint(b, -hw, hh),
  ];
}

function groundContacts(b, out) {
  // Contact normals point from a to b (the solver pushes a along -n and b
  // along +n); here b is the ground half-space or the wall, so the ground
  // normal points DOWN into the floor and the wall normals point out of
  // the field. (In y-down coordinates that is what "from the body toward
  // the ground" means.)
  const mu = Math.sqrt(b.friction * GROUND_MATERIAL.friction);
  // A box meets the ground at its two bottom corners and the midpoint of
  // its bottom face: three points hold a wide flat box (the tower's slab,
  // a deck plank) much steadier than two corner points alone.
  const pts = b.kind === 'circle'
    ? [{ x: b.x, y: b.y + b.r }, { x: b.x - b.r, y: b.y }, { x: b.x + b.r, y: b.y }]
    : [...corners(b), worldPoint(b, 0, b.h / 2)];
  for (const p of pts) {
    if (p.y > GROUND_Y - CONTACT_MARGIN) { const c = contact(b, null, p.x, GROUND_Y, 0, 1, p.y - GROUND_Y); c.mu = mu; out.push(c); }
    if (p.x < 0) { const c = contact(b, null, 0, p.y, -1, 0, -p.x); c.mu = mu; out.push(c); }
    if (p.x > FIELD_W) { const c = contact(b, null, FIELD_W, p.y, 1, 0, p.x - FIELD_W); c.mu = mu; out.push(c); }
  }
}

function circleCircle(a, b, out) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d, ny = dy / d;
  out.push(contact(a, b, a.x + nx * a.r, a.y + ny * a.r, nx, ny, rr - d));
}

function circleBox(circle, box, flip, out) {
  const l = localPoint(box, circle.x, circle.y);
  const hw = box.w / 2, hh = box.h / 2;
  const cx = clamp(l.x, -hw, hw), cy = clamp(l.y, -hh, hh);
  let nlx, nly, pen, plx, ply;
  if (cx === l.x && cy === l.y) {
    // Centre inside the box: push out through the nearest face.
    const dxf = hw - Math.abs(l.x), dyf = hh - Math.abs(l.y);
    if (dxf < dyf) { nlx = l.x >= 0 ? 1 : -1; nly = 0; pen = circle.r + dxf; plx = l.x + nlx * dxf; ply = l.y; }
    else { nlx = 0; nly = l.y >= 0 ? 1 : -1; pen = circle.r + dyf; plx = l.x; ply = l.y + nly * dyf; }
  } else {
    const dx = l.x - cx, dy = l.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= circle.r) return;
    nlx = dx / d; nly = dy / d; pen = circle.r - d; plx = cx; ply = cy;
  }
  const p = worldPoint(box, plx, ply);
  const c = Math.cos(box.angle), s = Math.sin(box.angle);
  // (nx, ny) as computed points from the box toward the circle. The contact
  // normal must point from a to b: with flip, a is the box (keep it);
  // without, a is the circle (negate it).
  let nx = nlx * c - nly * s, ny = nlx * s + nly * c;
  if (!flip) { nx = -nx; ny = -ny; }
  out.push(contact(flip ? box : circle, flip ? circle : box, p.x, p.y, nx, ny, pen));
}

function boxBox(a, b, out) {
  // SAT on both boxes' axes for the minimum-overlap axis...
  const axes = [];
  for (const bdy of [a, b]) {
    const c = Math.cos(bdy.angle), s = Math.sin(bdy.angle);
    axes.push({ x: c, y: s }, { x: -s, y: c });
  }
  const ca = corners(a), cb = corners(b);
  let best = null;
  for (const ax of axes) {
    let mnA = Infinity, mxA = -Infinity, mnB = Infinity, mxB = -Infinity;
    for (const p of ca) { const d = p.x * ax.x + p.y * ax.y; if (d < mnA) mnA = d; if (d > mxA) mxA = d; }
    for (const p of cb) { const d = p.x * ax.x + p.y * ax.y; if (d < mnB) mnB = d; if (d > mxB) mxB = d; }
    const overlap = Math.min(mxA, mxB) - Math.max(mnA, mnB);
    if (overlap <= -CONTACT_MARGIN) return;
    if (!best || overlap < best.overlap) {
      const dir = (b.x - a.x) * ax.x + (b.y - a.y) * ax.y >= 0 ? 1 : -1;
      best = { overlap: Math.max(overlap, 0), nx: ax.x * dir, ny: ax.y * dir };
    }
  }
  // ...and contact points from whichever corners sit inside the other box.
  let made = 0;
  for (const p of ca) {
    const l = localPoint(b, p.x, p.y);
    if (Math.abs(l.x) <= b.w / 2 + SLOP && Math.abs(l.y) <= b.h / 2 + SLOP) {
      out.push(contact(a, b, p.x, p.y, best.nx, best.ny, best.overlap));
      made++;
    }
  }
  for (const p of cb) {
    const l = localPoint(a, p.x, p.y);
    if (Math.abs(l.x) <= a.w / 2 + SLOP && Math.abs(l.y) <= a.h / 2 + SLOP) {
      out.push(contact(a, b, p.x, p.y, best.nx, best.ny, best.overlap));
      made++;
    }
  }
  if (made === 0) {
    out.push(contact(a, b, (a.x + b.x) / 2, (a.y + b.y) / 2, best.nx, best.ny, best.overlap));
  }
}

function collide(a, b, out) {
  if (a.kind === 'circle' && b.kind === 'circle') circleCircle(a, b, out);
  else if (a.kind === 'circle') circleBox(a, b, false, out);
  else if (b.kind === 'circle') circleBox(b, a, true, out);
  else boxBox(a, b, out);
}

function prepare(c, h) {
  const a = c.a, b = c.b;
  const rax = c.px - a.x, ray = c.py - a.y;
  const rbx = b ? c.px - b.x : 0, rby = b ? c.py - b.y : 0;
  c.rax = rax; c.ray = ray; c.rbx = rbx; c.rby = rby;
  // The closing speed first: a fast impact wakes a sleeping partner before
  // masses are read, so the sleeper takes its share of the hit.
  const va0 = velocityAt(a, c.px, c.py);
  const vb0 = b ? velocityAt(b, c.px, c.py) : { x: 0, y: 0 };
  const vn0 = (vb0.x - va0.x) * c.nx + (vb0.y - va0.y) * c.ny;
  if (vn0 < -WAKE_SPEED) {
    if (a.asleep) wakeBody(a);
    if (b && b.asleep) wakeBody(b);
  }
  const rnA = rax * c.ny - ray * c.nx;
  const rnB = b ? rbx * c.ny - rby * c.nx : 0;
  const kn = effInvMass(a) + (b ? effInvMass(b) : 0) + effInvI(a) * rnA * rnA + (b ? effInvI(b) * rnB * rnB : 0);
  c.massN = kn > 0 ? 1 / kn : 0;
  const tx = -c.ny, ty = c.nx;
  const rtA = rax * ty - ray * tx;
  const rtB = b ? rbx * ty - rby * tx : 0;
  const kt = effInvMass(a) + (b ? effInvMass(b) : 0) + effInvI(a) * rtA * rtA + (b ? effInvI(b) * rtB * rtB : 0);
  c.massT = kt > 0 ? 1 / kt : 0;
  // Restitution combines by the smaller of the two: a rubber ball bounces
  // off rubber, thuds onto wood and stone — which is also what keeps the
  // domino ball rolling along the ground instead of bouncing the line.
  const ea = a.restitution, eb = b ? b.restitution : GROUND_MATERIAL.restitution;
  const e = Math.min(ea, eb);
  const bounce = vn0 < -REST_SPEED ? -e * vn0 : 0;
  const baum = Math.min((BAUMGARTE / h) * Math.max(0, c.pen - SLOP), MAX_BIAS);
  c.bias = Math.max(baum, bounce);
  c.mu = c.linkedPair ? 0 : b ? Math.sqrt(a.friction * b.friction) : c.mu || Math.sqrt(a.friction * GROUND_MATERIAL.friction);
}

function applyImpulse(c, nx, ny, lambda) {
  const a = c.a, b = c.b;
  a.vx -= nx * lambda * effInvMass(a);
  a.vy -= ny * lambda * effInvMass(a);
  a.va -= effInvI(a) * (c.rax * (ny * lambda) - c.ray * (nx * lambda));
  if (b) {
    b.vx += nx * lambda * effInvMass(b);
    b.vy += ny * lambda * effInvMass(b);
    b.va += effInvI(b) * (c.rbx * (ny * lambda) - c.rby * (nx * lambda));
  }
}

function solve(c) {
  const a = c.a, b = c.b;
  // Normal impulse, accumulated and clamped to >= 0.
  let va = velocityAt(a, c.px, c.py);
  let vb = b ? velocityAt(b, c.px, c.py) : { x: 0, y: 0 };
  const vn = (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
  let lambda = (c.bias - vn) * c.massN;
  const jn = Math.max(0, c.jn + lambda);
  lambda = jn - c.jn;
  c.jn = jn;
  applyImpulse(c, c.nx, c.ny, lambda);
  // Friction impulse along the tangent, clamped by mu * jn.
  va = velocityAt(a, c.px, c.py);
  vb = b ? velocityAt(b, c.px, c.py) : { x: 0, y: 0 };
  const tx = -c.ny, ty = c.nx;
  const vt = (vb.x - va.x) * tx + (vb.y - va.y) * ty;
  let lt = -vt * c.massT;
  const maxF = c.mu * c.jn;
  const jt = clamp(c.jt + lt, -maxF, maxF);
  lt = jt - c.jt;
  c.jt = jt;
  applyImpulse(c, tx, ty, lt);
}

// -------------------------------------------------------------- stepping

export function createWorld() {
  return { bodies: [], springs: [], flashes: [], scene: 'empty', seed: 1, _cache: new Map() };
}

function contactKey(c) {
  return `${c.a.id}:${c.b ? c.b.id : 0}:${Math.round(c.px / 4)},${Math.round(c.py / 4)}`;
}

export function stepWorld(world, dt = STEP) {
  const h = dt / SUBSTEPS;
  // Pairs of bodies joined by a spring (for the friction rule in the
  // contact loop below).
  const linked = new Set();
  for (const s of world.springs) {
    if (s.a && s.b) linked.add(s.a.id < s.b.id ? `${s.a.id}:${s.b.id}` : `${s.b.id}:${s.a.id}`);
  }
  for (let sub = 0; sub < SUBSTEPS; sub++) {
    for (const b of world.bodies) {
      if (b.isStatic || b.asleep) continue;
      b.vy += GRAVITY * h;
      if (b.motor) {
        const dv = clamp(b.motor - b.va, -MOTOR_ACCEL * h, MOTOR_ACCEL * h);
        b.va += dv;
      }
    }
    for (const s of world.springs) applySpring(s, h);

    const contacts = [];
    const bs = world.bodies;
    for (let i = 0; i < bs.length; i++) {
      if (!bs[i].isStatic && !bs[i].asleep) groundContacts(bs[i], contacts);
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if ((a.isStatic || a.asleep) && (b.isStatic || b.asleep)) continue;
        const isLinked = linked.has(a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`);
        // Two spring-joined BOXES do not collide: the deck planks meet
        // end to end, and corner contacts between abutting ends pry the
        // joint apart — their bolts are the connection. A joined pair
        // involving a circle still collides (the car's chassis rests on
        // its wheels; they are tucked into it by design and the contact
        // is what the suspension works against), but frictionlessly:
        // friction at the wheel's tuck point would brake the wheels.
        if (isLinked && a.kind === 'box' && b.kind === 'box') continue;
        const before = contacts.length;
        collide(a, b, contacts);
        if (isLinked) {
          for (let k = before; k < contacts.length; k++) contacts[k].linkedPair = true;
        }
      }
    }
    for (const c of contacts) {
      prepare(c, h);
      // Warm start: reapply last substep's accumulated impulses for the
      // contact that was here before. Without it every substep rebuilds
      // a stack's whole support from zero and the solve (7 iterations)
      // only partly converges — the stack sinks and squirms under its
      // own weight. With it, each substep only has to absorb the new
      // gravity increment, and towers stand.
      const prev = world._cache.get(contactKey(c));
      if (prev) {
        c.jn = prev.jn;
        c.jt = prev.jt;
        if (c.jn) applyImpulse(c, c.nx, c.ny, c.jn);
        if (c.jt) applyImpulse(c, -c.ny, c.nx, c.jt);
      }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (const c of contacts) solve(c);
    }
    world._cache.clear();
    for (const c of contacts) {
      if (c.jn > 0) world._cache.set(contactKey(c), { jn: c.jn, jt: c.jt });
    }
    for (const b of bs) {
      if (b.isStatic || b.asleep) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.va * h;
    }
  }
  // Sleep bookkeeping, once per step: a body that has stayed slow for
  // SLEEP_TIME seconds freezes (motors never sleep — a driven wheel that
  // stops turning is a stalled car, not a resting one).
  for (const b of world.bodies) {
    if (b.isStatic || b.asleep || b.motor) continue;
    const slow = b.vx * b.vx + b.vy * b.vy < SLEEP_SPEED * SLEEP_SPEED && Math.abs(b.va) < 0.06;
    if (slow) {
      b.sleepTime += dt;
      if (b.sleepTime >= SLEEP_TIME) {
        b.asleep = true;
        b.vx = 0; b.vy = 0; b.va = 0;
      }
    } else {
      b.sleepTime = 0;
    }
  }
  for (const f of world.flashes) f.age += dt;
  world.flashes = world.flashes.filter((f) => f.age < FLASH_LIFE);
}

// --------------------------------------------------------------- scenes

export function buildScene(world, name, seed = 1) {
  world.bodies = [];
  world.springs = [];
  world.flashes = [];
  world.scene = name;
  world.seed = seed;
  if (world._cache) world._cache.clear();
  const rng = createRandom(seed * 7919 + 13);
  void rng; // constructions below are exact; the seed fixes the world anyway
  if (name === 'tower') buildTower(world);
  else if (name === 'bridge') buildBridge(world);
  else if (name === 'domino') buildDomino(world);
  else if (name === 'pyramid') buildPyramid(world);
  // 'empty' builds nothing.
}

function buildTower(world) {
  // Crane: a static post and arm on the left.
  addBox(world, 'steel', 120, 420, 26, 640, { static: true });
  addBox(world, 'steel', 320, 108, 440, 22, { static: true });
  // Wrecking ball on its cable.
  const arm = world.bodies[1];
  const ball = addCircle(world, 'steel', 290, 300, 36);
  addSpring(world, arm, ball, { x: 200, y: 0 }, { x: 0, y: -30 }, 260, 2.5);
  // The tower: stone slab, five wood storeys.
  addBox(world, 'stone', 800, GROUND_Y - 8, 260, 16);
  let base = GROUND_Y - 16;
  for (let storey = 0; storey < 5; storey++) {
    addBox(world, 'wood', 800 - 62, base - 37, 20, 74);
    addBox(world, 'wood', 800 + 62, base - 37, 20, 74);
    addBox(world, 'wood', 800, base - 84, 168, 20);
    if (storey === 2) addBox(world, 'glass', 800, base - 94 - 21, 42, 42);
    if (storey === 4) {
      addBox(world, 'wood', 800 - 30, base - 94 - 18, 36, 36);
      addCircle(world, 'rubber', 800, base - 94 - 24, 24);
    }
    base -= 94;
  }
  // A small stack beside it.
  addBox(world, 'wood', 1130, GROUND_Y - 22, 44, 44);
  addBox(world, 'wood', 1130, GROUND_Y - 66, 44, 44);
  addBox(world, 'glass', 1130, GROUND_Y - 88 - 16, 36, 32);
}

function buildBridge(world) {
  // Two cliffs with a notch each; deck top flush at y = 560.
  addBox(world, 'stone', 215, 680, 430, 208, { static: true });
  addBox(world, 'stone', 1065, 680, 430, 208, { static: true });
  addBox(world, 'stone', 150, 568, 300, 16, { static: true });
  addBox(world, 'stone', 1130, 568, 300, 16, { static: true });
  // The deck: three planks bolted end to end.
  const planks = [
    addBox(world, 'wood', 416, 568, 232, 16),
    addBox(world, 'wood', 648, 568, 232, 16),
    addBox(world, 'wood', 880, 568, 232, 16),
  ];
  for (let j = 0; j < 2; j++) {
    addSpring(world, planks[j], planks[j + 1], { x: 114, y: -6 }, { x: -114, y: -6 }, 400, 9);
    addSpring(world, planks[j], planks[j + 1], { x: 114, y: 6 }, { x: -114, y: 6 }, 400, 9);
  }
  // Piers whose tops exactly touch the deck's underside.
  for (const x of [532, 648, 764]) addBox(world, 'wood', x, 656, 90, 160);
  // The car: chassis, glass cabin, two driven wheels on soft suspension.
  const chassis = addBox(world, 'wood', 190, 492, 118, 26);
  addBox(world, 'glass', 168, 466, 52, 26);
  const rear = addCircle(world, 'rubber', 152, 522, 24, { motor: 10 });
  const front = addCircle(world, 'rubber', 228, 522, 24, { motor: 10 });
  for (const [wheel, sx] of [[rear, -1], [front, 1]]) {
    addSpring(world, chassis, wheel, { x: sx * 38, y: 10 }, { x: 0, y: 0 }, 95, 11);
    addSpring(world, chassis, wheel, { x: sx * 52, y: -6 }, { x: 0, y: 0 }, 60, 9);
  }
}

function buildDomino(world) {
  // A propped steel ramp, high side left, and the ball that runs down it.
  addBox(world, 'steel', 255, 520, 430, 18, { static: true, angle: 0.42 });
  addBox(world, 'stone', 415, 672, 38, 128, { static: true });
  addCircle(world, 'rubber', 105, 392, 21);
  // Thirteen dominoes, every third one glass; the first already leans.
  for (let i = 0; i < 13; i++) {
    const mat = i % 3 === 2 ? 'glass' : 'wood';
    addBox(world, mat, 500 + i * 47, GROUND_Y - 44, 15, 88, { angle: i === 0 ? 0.05 : 0 });
  }
  // The end stack.
  addBox(world, 'wood', 1175, GROUND_Y - 22, 44, 44);
  addBox(world, 'wood', 1175, GROUND_Y - 66, 44, 44);
  addCircle(world, 'rubber', 1175, GROUND_Y - 88 - 22, 22);
}

function buildPyramid(world) {
  // Six rows of boxes, 6 - r in row r, the top row glass.
  for (let r = 0; r < 6; r++) {
    const n = 6 - r;
    const y = GROUND_Y - 23 - r * 47;
    const mat = r === 5 ? 'glass' : 'wood';
    for (let i = 0; i < n; i++) {
      addBox(world, mat, 640 + (i - (n - 1) / 2) * 47, y, 46, 46);
    }
  }
  // Two stone posts holding a plank the balls rest on.
  addBox(world, 'stone', 300, 499, 20, 474, { static: true });
  addBox(world, 'stone', 980, 499, 20, 474, { static: true });
  addBox(world, 'wood', 640, 262, 720, 16);
  const mats = ['rubber', 'glass', 'rubber', 'steel', 'rubber', 'glass', 'rubber'];
  for (let i = 0; i < 7; i++) addCircle(world, mats[i], 400 + i * 80, 232, 21);
}
