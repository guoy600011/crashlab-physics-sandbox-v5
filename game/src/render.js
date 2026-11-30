// CrashLab — drawing only: the night scene (sky gradient, two hill layers,
// a faint grid, the ground), the bodies in their material colours, springs
// as cords, explosion flashes, the placement ghost, and the one-row toolbar
// with its banner line. The logical field is 1280x800; the renderer scales
// it to the window and centres it.

import { FIELD_H, FIELD_W, GROUND_Y, MATERIALS, SCENES, TOOLS, sceneBanner } from './config.js';
import { worldPoint } from './world.js';

export const TOOLBAR_H = 52;
export const BANNER_H = 26;

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const TEXT = '#eef1f5';
const MUTED = '#9fb0c3';
const ACCENT = '#f5b942';

// Toolbar geometry, shared with input.js so clicks land on the drawn buttons.
export function toolbarLayout() {
  const tools = TOOLS.map((t, i) => ({ id: t.id, label: t.label, x: 138 + i * 84, y: 8, w: 78, h: 36 }));
  const scenes = SCENES.map((s, i) => ({ id: s.id, label: s.label, x: 818 + i * 92, y: 8, w: 86, h: 36 }));
  return { tools, scenes };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD_W, canvas.height / FIELD_H);
    view.x = (canvas.width - FIELD_W * view.scale) / 2;
    view.y = (canvas.height - FIELD_H * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Convert a client (CSS pixel) point to logical field coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawScene(world) {
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#0e1a2e');
    sky.addColorStop(1, '#274b73');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    // Hills: two soft silhouettes resting on the ground line.
    ctx.fillStyle = '#1d3552';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= FIELD_W; x += 32) {
      ctx.lineTo(x, GROUND_Y - 120 - 70 * Math.sin(x * 0.004 + 1.2) - 30 * Math.sin(x * 0.011));
    }
    ctx.lineTo(FIELD_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#24425f';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= FIELD_W; x += 32) {
      ctx.lineTo(x, GROUND_Y - 55 - 38 * Math.sin(x * 0.006 + 4.0) - 16 * Math.sin(x * 0.017 + 2.0));
    }
    ctx.lineTo(FIELD_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Faint grid.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < FIELD_W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, GROUND_Y); }
    for (let y = 40; y < GROUND_Y; y += 40) { ctx.moveTo(0, y); ctx.lineTo(FIELD_W, y); }
    ctx.stroke();
    // Bodies (drawn before the ground fill so statics that reach below the
    // ground line — cliffs, the crane post — are trimmed by it).
    for (const s of world.springs) drawSpring(s);
    for (const b of world.bodies) drawBody(b);
    for (const f of world.flashes) drawFlash(f);
    // Ground.
    ctx.fillStyle = '#3a4a3a';
    ctx.fillRect(0, GROUND_Y, FIELD_W, FIELD_H - GROUND_Y);
    ctx.fillStyle = '#5c7a4d';
    ctx.fillRect(0, GROUND_Y, FIELD_W, 3);
  }

  function drawSpring(s) {
    const pa = s.a ? worldPoint(s.a, s.ax, s.ay) : { x: s.ax, y: s.ay };
    const pb = worldPoint(s.b, s.bx, s.by);
    ctx.strokeStyle = 'rgba(207,216,227,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  function drawBody(b) {
    const mat = MATERIALS[b.material];
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = mat.fill;
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    if (b.kind === 'circle') {
      ctx.globalAlpha = b.material === 'glass' ? 0.8 : 1;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // A spoke and hub so rotation (rolling, motors) reads at a glance.
      ctx.strokeStyle = mat.edge;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.92, 0);
      ctx.moveTo(0, 0);
      ctx.lineTo(-b.r * 0.45, b.r * 0.78);
      ctx.moveTo(0, 0);
      ctx.lineTo(-b.r * 0.45, -b.r * 0.78);
      ctx.stroke();
      ctx.fillStyle = mat.edge;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = b.material === 'glass' ? 0.75 : 1;
      const hw = b.w / 2, hh = b.h / 2;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeRect(-hw, -hh, b.w, b.h);
      // A lighter top edge: catches the eye on beams and planks.
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw + 2, -hh + 1.5);
      ctx.lineTo(hw - 2, -hh + 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFlash(f) {
    const t = f.age / 0.35;
    const r = 30 + 150 * t;
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
    g.addColorStop(0, `rgba(255,214,120,${0.85 * (1 - t)})`);
    g.addColorStop(0.5, `rgba(245,130,60,${0.45 * (1 - t)})`);
    g.addColorStop(1, 'rgba(245,130,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGhost(ghost) {
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    ctx.fillStyle = 'rgba(245,185,66,0.16)';
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.strokeRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.restore();
  }

  function drawToolbar(world, ui) {
    ctx.fillStyle = 'rgba(9,16,27,0.94)';
    ctx.fillRect(0, 0, FIELD_W, TOOLBAR_H);
    ctx.fillStyle = ACCENT;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CRASHLAB', 14, TOOLBAR_H / 2 + 1);
    const layout = toolbarLayout();
    for (const btn of layout.tools) {
      const active = ui.tool === btn.id;
      roundRect(btn.x, btn.y, btn.w, btn.h, 7);
      ctx.fillStyle = active ? ACCENT : 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.fillStyle = active ? '#131a26' : TEXT;
      ctx.font = `600 13.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    }
    for (const btn of layout.scenes) {
      const active = ui.scene === btn.id;
      roundRect(btn.x, btn.y, btn.w, btn.h, 7);
      ctx.fillStyle = active ? 'rgba(245,185,66,0.22)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = active ? ACCENT : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = active ? ACCENT : MUTED;
      ctx.font = `600 13.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    }
    // Banner line under the toolbar.
    ctx.fillStyle = 'rgba(9,16,27,0.55)';
    ctx.fillRect(0, TOOLBAR_H, FIELD_W, BANNER_H);
    ctx.fillStyle = TEXT;
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(sceneBanner(world.scene), 14, TOOLBAR_H + BANNER_H / 2 + 1);
  }

  /** Paint one frame. `ui` carries the selected tool/scene and an optional ghost. */
  function draw(world, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0a1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawScene(world);
    if (ui.ghost) drawGhost(ui.ghost);
    drawToolbar(world, ui);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw, toLogical };
}
