// CrashLab's physics world: rigid boxes and circles, springs, explosions and the
// four one-click scenes. No drawing and no browser in here — step() advances the
// simulation in fixed substeps, and the renderer paints whatever state results.
//
// Bodies are boxes (w x h) or circles (r), each with a material from config.js.
// Contacts come from circle-circle, circle-box and box-box (SAT) tests; an impulse
// solver with friction runs several passes per substep, which is what lets towers
// stand, bridges sag and dominoes fall in a line instead of jittering apart.

import { FIELD, GRAVITY, MATERIALS, SOLVER } from './config.js';

let nextId = 1;

function makeBody(shape, x, y, opts) {
  const mat = MATERIALS[opts.material ?? 'wood'];
  const body = {
    id: nextId++,
    shape,
    x, y,
    angle: opts.angle ?? 0,
    vx: 0, vy: 0, va: 0,
    w: opts.w ?? 0, h: opts.h ?? 0, r: opts.r ?? 0,
    material: opts.material ?? 'wood',
    friction: opts.friction ?? mat.friction,
    restitution: opts.restitution ?? mat.restitution,
    isStatic: opts.isStatic ?? false,
    motor: opts.motor ?? 0,
    label: opts.label ?? '',
    touching: false,
  };
  if (body.isStatic) {
    body.invMass = 0; body.invInertia = 0;
  } else if (shape === 'circle') {
    const mass = mat.density * Math.PI * body.r * body.r / 1000;
    body.invMass = 1 / mass;
    body.invInertia = 1 / (0.5 * mass * body.r * body.r);
  } else {
    const mass = mat.density * body.w * body.h / 1000;
    body.invMass = 1 / mass;
    body.invInertia = 1 / ((mass * (body.w * body.w + body.h * body.h)) / 12);
  }
  return body;
}

const cos = (b) => Math.cos(b.angle);
const sin = (b) => Math.sin(b.angle);

/** A body's local point in world space. */
export function localToWorld(b, lx, ly) {
  const c = cos(b), s = sin(b);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

/** A world point in a body's local frame. */
function worldToLocal(b, px, py) {
  const c = cos(b), s = sin(b);
  const dx = px - b.x, dy = py - b.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function pointVelocity(b, px, py) {
  return { x: b.vx - b.va * (py - b.y), y: b.vy + b.va * (px - b.x) };
}

function applyImpulse(b, jx, jy, px, py) {
  if (b.isStatic) return;
  b.vx += jx * b.invMass;
  b.vy += jy * b.invMass;
  b.va += ((px - b.x) * jy - (py - b.y) * jx) * b.invInertia;
}

// ---- contact generation: each returns contacts {a, b, nx, ny, pen, px, py} ----

function contactCircleCircle(a, b, out) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.001;
  const nx = dx / d, ny = dy / d;
  out.push({ a, b, nx, ny, pen: rr - d, px: a.x + nx * a.r, py: a.y + ny * a.r });
}

function contactCircleBox(circle, box, out) {
  const lp = worldToLocal(box, circle.x, circle.y);
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lp.x));
  const cy = Math.max(-hh, Math.min(hh, lp.y));
  let nx, ny, pen, px, py;
  if (cx === lp.x && cy === lp.y) {
    // Centre inside the box: leave by the nearest face.
    const dxl = hw - Math.abs(lp.x), dyl = hh - Math.abs(lp.y);
    let lnx = 0, lny = 0;
    if (dxl < dyl) { lnx = lp.x >= 0 ? 1 : -1; pen = dxl + circle.r; }
    else { lny = lp.y >= 0 ? 1 : -1; pen = dyl + circle.r; }
    const c = cos(box), s = sin(box);
    nx = lnx * c - lny * s; ny = lnx * s + lny * c;
    px = circle.x; py = circle.y;
  } else {
    const wp = localToWorld(box, cx, cy);
    const dx = circle.x - wp.x, dy = circle.y - wp.y;
    const d = Math.hypot(dx, dy);
    if (d >= circle.r) return;
    nx = dx / (d || 1); ny = dy / (d || 1);
    pen = circle.r - d; px = wp.x; py = wp.y;
  }
  // Normal must point from the box toward the circle; flip into (a -> b) order.
  out.push({ a: box, b: circle, nx, ny, pen, px, py });
}

function boxVertices(b) {
  const hw = b.w / 2, hh = b.h / 2;
  return [
    localToWorld(b, -hw, -hh), localToWorld(b, hw, -hh),
    localToWorld(b, hw, hh), localToWorld(b, -hw, hh),
  ];
}

function pointInBox(p, box) {
  const lp = worldToLocal(box, p.x, p.y);
  return Math.abs(lp.x) <= box.w / 2 && Math.abs(lp.y) <= box.h / 2;
}

function contactBoxBox(a, b, out) {
  const axes = [];
  for (const body of [a, b]) {
    const c = cos(body), s = sin(body);
    axes.push({ x: c, y: s }, { x: -s, y: c });
  }
  let best = null;
  for (const axis of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const v of boxVertices(a)) { const d = v.x * axis.x + v.y * axis.y; if (d < minA) minA = d; if (d > maxA) maxA = d; }
    for (const v of boxVertices(b)) { const d = v.x * axis.x + v.y * axis.y; if (d < minB) minB = d; if (d > maxB) maxB = d; }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return;
    if (best === null || overlap < best.pen) {
      let { x: nx, y: ny } = axis;
      if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
      best = { nx, ny, pen: overlap };
    }
  }
  const points = [];
  for (const v of boxVertices(a)) if (pointInBox(v, b)) points.push(v);
  for (const v of boxVertices(b)) if (pointInBox(v, a)) points.push(v);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  if (points.length > 2) {
    // Keep the two most separated penetrating vertices.
    let p1 = points[0], p2 = points[1], far = -1;
    for (const p of points) for (const q of points) {
      const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (d > far) { far = d; p1 = p; p2 = q; }
    }
    out.push({ a, b, ...best, px: p1.x, py: p1.y }, { a, b, ...best, px: p2.x, py: p2.y });
    return;
  }
  for (const p of points) out.push({ a, b, ...best, px: p.x, py: p.y });
}

function contactsFor(a, b, out) {
  if (a.shape === 'circle' && b.shape === 'circle') contactCircleCircle(a, b, out);
  else if (a.shape === 'circle' && b.shape === 'box') contactCircleBox(a, b, out);
  else if (a.shape === 'box' && b.shape === 'circle') contactCircleBox(b, a, out);
  else contactBoxBox(a, b, out);
}

function solveContact(ct) {
  const { a, b, nx, ny } = ct;
  const pa = pointVelocity(a, ct.px, ct.py);
  const pb = pointVelocity(b, ct.px, ct.py);
  const rvx = pb.x - pa.x, rvy = pb.y - pa.y;
  const vn = rvx * nx + rvy * ny;
  const ra = { x: ct.px - a.x, y: ct.py - a.y };
  const rb = { x: ct.px - b.x, y: ct.py - b.y };
  const raCn = ra.x * ny - ra.y * nx, rbCn = rb.x * ny - rb.y * nx;
  const massN = a.invMass + b.invMass + a.invInertia * raCn * raCn + b.invInertia * rbCn * rbCn;
  if (massN === 0) return;
  let jn = 0;
  if (vn < 0) {
    const rest = vn < -60 ? Math.max(a.restitution, b.restitution) : 0;
    jn = (-(1 + rest) * vn) / massN;
    applyImpulse(a, -jn * nx, -jn * ny, ct.px, ct.py);
    applyImpulse(b, jn * nx, jn * ny, ct.px, ct.py);
  }
  // Friction, against the post-impulse tangential relative velocity.
  const pa2 = pointVelocity(a, ct.px, ct.py);
  const pb2 = pointVelocity(b, ct.px, ct.py);
  const tx = -ny, ty = nx;
  const vt = (pb2.x - pa2.x) * tx + (pb2.y - pa2.y) * ty;
  const raCt = ra.x * ty - ra.y * tx, rbCt = rb.x * ty - rb.y * tx;
  const massT = a.invMass + b.invMass + a.invInertia * raCt * raCt + b.invInertia * rbCt * rbCt;
  if (massT > 0) {
    let jt = -vt / massT;
    const mu = Math.sqrt(a.friction * b.friction);
    const maxF = mu * Math.max(jn, 0.5);
    jt = Math.max(-maxF, Math.min(maxF, jt));
    applyImpulse(a, -jt * tx, -jt * ty, ct.px, ct.py);
    applyImpulse(b, jt * tx, jt * ty, ct.px, ct.py);
  }
  a.touching = true; b.touching = true;
}

function separate(ct) {
  const { a, b, nx, ny, pen } = ct;
  const total = a.invMass + b.invMass;
  if (total === 0 || pen <= 0) return;
  const push = Math.min(pen, 12) * 0.7 / total;
  a.x -= nx * push * a.invMass; a.y -= ny * push * a.invMass;
  b.x += nx * push * b.invMass; b.y += ny * push * b.invMass;
}

// ---- the world ----

export function createWorld(random) {
  const state = {
    bodies: [], springs: [], particles: [],
    gravitySign: 1, time: 0, flash: 0, scene: 'tower',
    banner: '', bannerUntil: 0,
  };

  function addBox(x, y, w, h, opts = {}) {
    const body = makeBody('box', x, y, { ...opts, w, h });
    state.bodies.push(body);
    return body;
  }
  function addCircle(x, y, r, opts = {}) {
    const body = makeBody('circle', x, y, { ...opts, r });
    state.bodies.push(body);
    return body;
  }
  function addSpring(a, b, la, lb, opts = {}) {
    const spring = {
      a, b, lax: la.x, lay: la.y, lbx: lb.x, lby: lb.y,
      rest: opts.rest ?? 0, stiffness: opts.stiffness ?? 60, damping: opts.damping ?? 4,
      kind: opts.kind ?? 'spring',
    };
    if (!opts.rest) {
      const pa = localToWorld(a, la.x, la.y), pb = localToWorld(b, lb.x, lb.y);
      spring.rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    }
    state.springs.push(spring);
    return spring;
  }
  function removeBody(body) {
    state.bodies = state.bodies.filter((b) => b !== body);
    state.springs = state.springs.filter((s) => s.a !== body && s.b !== body);
  }
  function clearDynamics() {
    state.bodies = state.bodies.filter((b) => b.isStatic);
    state.springs = [];
    state.particles = [];
  }
  function addStatics() {
    addBox(FIELD.width / 2, FIELD.groundY + 32, FIELD.width + 800, 64, { isStatic: true, material: 'stone', label: 'ground' });
    addBox(-40, FIELD.height / 2, 60, FIELD.height * 2, { isStatic: true, material: 'stone', label: 'wall' });
    addBox(FIELD.width + 40, FIELD.height / 2, 60, FIELD.height * 2, { isStatic: true, material: 'stone', label: 'wall' });
  }
  function reset(scene) {
    state.bodies = []; state.springs = []; state.particles = [];
    state.gravitySign = 1; state.flash = 0;
    state.scene = scene;
    addStatics();
    BUILDERS[scene]?.(api, random);
  }
  function explode(x, y, radius = 190, power = 950) {
    state.flash = 0.22;
    for (const b of state.bodies) {
      if (b.isStatic) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 60) continue;
      const fall = Math.max(0, 1 - d / (radius + 60));
      const push = power * fall * (0.35 + Math.min(1, b.invMass));
      b.vx += (dx / (d || 1)) * push;
      b.vy += (dy / (d || 1)) * push - 160 * fall;
      b.va += (random() - 0.5) * 9 * fall;
    }
    for (let i = 0; i < 26; i++) {
      const ang = random() * Math.PI * 2;
      const speed = 120 + random() * 620;
      state.particles.push({
        x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 120,
        life: 0, maxLife: 0.45 + random() * 0.5, size: 2 + random() * 4,
        color: ['#f5b942', '#e5534b', '#eef1f5', '#8d99ae'][i % 4],
      });
    }
  }
  function bodyAt(x, y) {
    for (let i = state.bodies.length - 1; i >= 0; i--) {
      const b = state.bodies[i];
      if (b.isStatic && b.label !== 'cliff') continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r) return b;
      } else {
        const lp = worldToLocal(b, x, y);
        if (Math.abs(lp.x) <= b.w / 2 && Math.abs(lp.y) <= b.h / 2) return b;
      }
    }
    return null;
  }

  function substep(dt) {
    const g = GRAVITY * state.gravitySign;
    for (const b of state.bodies) {
      if (b.isStatic) continue;
      b.vy += g * dt;
      if (b.motor) {
        // A driven wheel: the motor holds its spin against the friction torque the
        // ground answers with, which is what actually pushes the vehicle forward.
        b.va += (b.motor - b.va) * Math.min(1, 30 * dt);
      }
      b.vx *= 0.999; b.vy *= 0.999; b.va *= 0.995;
    }
    // Springs as forces at their anchor points.
    for (const s of state.springs) {
      const pa = localToWorld(s.a, s.lax, s.lay);
      const pb = localToWorld(s.b, s.lbx, s.lby);
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 0.001;
      const dirx = dx / len, diry = dy / len;
      const va = pointVelocity(s.a, pa.x, pa.y);
      const vb = pointVelocity(s.b, pb.x, pb.y);
      const rel = (vb.x - va.x) * dirx + (vb.y - va.y) * diry;
      const f = s.stiffness * (len - s.rest) * 8 + s.damping * rel;
      if (!s.a.isStatic) applyImpulse(s.a, dirx * f * dt, diry * f * dt, pa.x, pa.y);
      if (!s.b.isStatic) applyImpulse(s.b, -dirx * f * dt, -diry * f * dt, pb.x, pb.y);
    }
    for (const b of state.bodies) {
      if (b.isStatic) continue;
      // A speed cap as a safety net: nothing in the yard legitimately moves this
      // fast, and one bad contact must not be able to eject a part off the field.
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 2200) { b.vx *= 2200 / speed; b.vy *= 2200 / speed; }
      if (b.va > 40) b.va = 40; else if (b.va < -40) b.va = -40;
      b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.va * dt;
      b.touching = false;
    }
    const contacts = [];
    const bs = state.bodies;
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if (a.isStatic && b.isStatic) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const reach = (a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2) + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
        if (dx * dx + dy * dy > reach * reach) continue;
        contactsFor(a, b, contacts);
      }
    }
    for (let pass = 0; pass < SOLVER.iterations; pass++) {
      for (const ct of contacts) solveContact(ct);
    }
    for (const ct of contacts) separate(ct);
    // Particles ride along, purely decorative.
    for (const p of state.particles) {
      p.life += dt;
      p.vy += GRAVITY * 0.55 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    state.particles = state.particles.filter((p) => p.life < p.maxLife && p.y < FIELD.groundY + 4);
    if (state.flash > 0) state.flash -= dt;
  }

  function step(dt) {
    state.time += dt;
    const sub = SOLVER.substeps;
    for (let i = 0; i < sub; i++) substep(dt / sub);
    // Anything that escaped the yard is gone.
    for (const b of [...state.bodies]) {
      if (!b.isStatic && (b.y > FIELD.height + 500 || b.x < -500 || b.x > FIELD.width + 500)) removeBody(b);
    }
  }

  const api = { state, addBox, addCircle, addSpring, removeBody, clearDynamics, reset, explode, bodyAt, step };
  return api;
}

// ---- scenes: the constructions a player (and the screenshots) start from ----

function buildTower(world, random) {
  const { addBox, addCircle, addSpring } = world;
  // Crane: a post and an arm on the left, the wrecking ball hanging from the arm,
  // pulled back so letting go swings it into the tower's flank.
  addBox(120, 420, 26, 640, { isStatic: true, material: 'steel', label: 'crane' });
  const arm = addBox(320, 108, 440, 22, { isStatic: true, material: 'steel', label: 'crane' });
  const ball = addCircle(290, 300, 36, { material: 'steel' });
  addSpring(arm, ball, { x: 200, y: 0 }, { x: 0, y: -30 }, { stiffness: 260, damping: 2.5, kind: 'cable' });
  void random;
  // The tower: five storeys of posts and beams, a glass crown, crates beside it.
  const baseX = 800;
  addBox(baseX, FIELD.groundY - 8, 260, 16, { material: 'stone' });
  let y = FIELD.groundY - 16;
  for (let level = 0; level < 5; level++) {
    const postH = 74;
    addBox(baseX - 62, y - postH / 2, 20, postH, { material: 'wood' });
    addBox(baseX + 62, y - postH / 2, 20, postH, { material: 'wood' });
    y -= postH;
    addBox(baseX, y - 10, 168, 20, { material: 'wood' });
    y -= 20;
    if (level === 2) addBox(baseX, y - 21, 42, 42, { material: 'glass' });
    if (level === 2) y -= 42;
    if (level === 4) addBox(baseX - 30, y - 18, 36, 36, { material: 'wood' });
    if (level === 4) y -= 36;
  }
  addCircle(baseX, y - 24, 24, { material: 'rubber' });
  addBox(1130, FIELD.groundY - 22, 44, 44, { material: 'wood' });
  addBox(1130, FIELD.groundY - 66, 44, 44, { material: 'wood' });
  addBox(1130, FIELD.groundY - 104, 36, 32, { material: 'glass' });
  world.state.banner = 'Wrecking tower: drag the steel ball back and let go — or drop a bomb on it';
}

function buildBridge(world) {
  const { addBox, addCircle, addSpring } = world;
  // Two cliffs and a pit between them. Each cliff top has a notch one plank deep
  // at the gap: the main block's top is at 576, a filler strip brings the outer
  // top to 560, and the deck sits in the notch with its top flush at 560.
  addBox(215, 680, 430, 208, { isStatic: true, material: 'stone', label: 'cliff' });
  addBox(1065, 680, 430, 208, { isStatic: true, material: 'stone', label: 'cliff' });
  addBox(150, 568, 300, 16, { isStatic: true, material: 'stone', label: 'cliff' });
  addBox(1130, 568, 300, 16, { isStatic: true, material: 'stone', label: 'cliff' });
  // The bridge: seven deck planks bolted end to end with stiff springs so the
  // deck carries as one beam, its ends resting in the cliff notches, propped by
  // two trestles in the pit — a post with a wide cap under the middle planks.
  // Three long planks, so there are only two joints — and each joint sits
  // directly over a trestle cap, so a wheel crossing it cannot push the ends
  // down. Bolt springs tie the joints; a third trestle props the middle plank.
  const deck = [];
  for (let i = 0; i < 3; i++) {
    deck.push(addBox(416 + i * 232, 568, 232, 16, { material: 'wood' }));
  }
  for (let i = 0; i + 1 < deck.length; i++) {
    addSpring(deck[i], deck[i + 1], { x: 114, y: -6 }, { x: -114, y: -6 }, { stiffness: 400, damping: 9 });
    addSpring(deck[i], deck[i + 1], { x: 114, y: 6 }, { x: -114, y: 6 }, { stiffness: 400, damping: 9 });
  }
  for (const prop of [532, 648, 764]) {
    // One chunky pier per prop, top exactly at the deck's underside. A separate
    // cap on a narrow post tips off under an off-centre load; a pier cannot.
    addBox(prop, 656, 90, 160, { material: 'wood' });
  }
  // The car: a crate chassis on two motor wheels, spring suspension.
  const chassis = addBox(190, 492, 118, 26, { material: 'wood', label: 'car' });
  addBox(168, 466, 52, 26, { material: 'glass', label: 'car' });
  const w1 = addCircle(152, 522, 24, { material: 'rubber', motor: 10, label: 'car' });
  const w2 = addCircle(228, 522, 24, { material: 'rubber', motor: 10, label: 'car' });
  addSpring(chassis, w1, { x: -38, y: 10 }, { x: 0, y: 0 }, { stiffness: 95, damping: 11 });
  addSpring(chassis, w2, { x: 38, y: 10 }, { x: 0, y: 0 }, { stiffness: 95, damping: 11 });
  addSpring(chassis, w1, { x: -52, y: -6 }, { x: 0, y: 0 }, { stiffness: 60, damping: 9 });
  addSpring(chassis, w2, { x: 52, y: -6 }, { x: 0, y: 0 }, { stiffness: 60, damping: 9 });
  world.state.banner = 'Bridge run: the car drives itself — will the bridge hold?';
}

function buildDomino(world, random) {
  const { addBox, addCircle } = world;
  // A ramp the ball rolls down, then a curving line of dominoes, then a crate stack.
  const ramp = addBox(255, 520, 430, 18, { isStatic: true, material: 'steel', label: 'ramp', angle: 0.42 });
  void ramp;
  // A stone prop under the ramp's lower half, so the ramp reads as built, not floating.
  addBox(415, 672, 38, 128, { isStatic: true, material: 'stone', label: 'ramp prop' });
  addCircle(105, 392, 21, { material: 'rubber' });
  for (let i = 0; i < 13; i++) {
    const x = 500 + i * 47;
    // The first domino leans a hair toward the line, so the rolling ball only has
    // to brush it to start the wave.
    addBox(x, FIELD.groundY - 44, 15, 88, { material: i % 3 === 2 ? 'glass' : 'wood', angle: i === 0 ? 0.05 : 0 });
  }
  addBox(1175, FIELD.groundY - 22, 44, 44, { material: 'wood' });
  addBox(1175, FIELD.groundY - 66, 44, 44, { material: 'wood' });
  addCircle(1175, FIELD.groundY - 112, 22, { material: 'rubber' });
  world.state.banner = 'Domino run: nudge the first one — or roll the ball';
  void random;
}

function buildPyramid(world) {
  const { addBox, addCircle } = world;
  const size = 46;
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const n = rows - row;
    const y = FIELD.groundY - size / 2 - row * (size + 1);
    for (let i = 0; i < n; i++) {
      const x = 640 + (i - (n - 1) / 2) * (size + 1);
      addBox(x, y, size, size, { material: row === rows - 1 ? 'glass' : 'wood' });
    }
  }
  // A gate of balls above, held by one plank across two posts: pull a post and it rains.
  addBox(300, 499, 20, 474, { material: 'stone' });
  addBox(980, 499, 20, 474, { material: 'stone' });
  addBox(640, 262, 720, 16, { material: 'wood', label: 'gate' });
  const kinds = ['rubber', 'glass', 'rubber', 'steel', 'rubber', 'glass', 'rubber'];
  for (let i = 0; i < kinds.length; i++) {
    addCircle(400 + i * 80, 232, 21, { material: kinds[i] });
  }
  world.state.banner = 'Pyramid & rain: erase a stone post and the sky falls in';
}

const BUILDERS = {
  tower: buildTower,
  bridge: buildBridge,
  domino: buildDomino,
  pyramid: buildPyramid,
  empty: (world) => { world.state.banner = 'Empty yard: pick a part and click to drop it'; },
};
