// CrashLab's renderer: the world's state in, pixels out. The 1280x800 field is
// scaled to fit the window and centred. Flat-shaded parts with a darker edge and
// one detail per material (wood grain, steel rivets, glass shine, a rubber stripe),
// springs drawn as coils and cables as straight lines, explosion sparks on top.
// The scene's hint banner is painted inside the field so screenshots carry it.

import { FIELD, FONT, MATERIALS, PALETTE } from './config.js';
import { localToWorld } from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, w: 0, h: 0 };

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    view = { scale, ox: (w - FIELD.width * scale) / 2, oy: (h - FIELD.height * scale) / 2, w, h };
    canvas.dataset.dpr = String(dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  /** Pointer position in field coordinates (the input module uses the same maths). */
  function toField(clientX, clientY) {
    return { x: (clientX - view.ox) / view.scale, y: (clientY - view.oy) / view.scale };
  }

  function drawBody(b) {
    const mat = MATERIALS[b.material];
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = mat.fill;
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2.5;
    if (b.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      if (b.material === 'rubber') {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (b.material === 'steel') {
        ctx.beginPath();
        ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fill();
      } else if (b.material === 'glass') {
        ctx.beginPath();
        ctx.moveTo(-b.r * 0.4, b.r * 0.5);
        ctx.lineTo(b.r * 0.1, -b.r * 0.55);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (b.motor) {
        // A hub and one spoke, so a driving wheel reads as turning.
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fillStyle = mat.edge;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(b.r - 3, 0);
        ctx.strokeStyle = mat.edge;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    } else {
      const w = b.w, h = b.h;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      if (b.material === 'wood' && w > 30 && h > 10) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(138,90,36,0.5)';
        ctx.lineWidth = 1.5;
        if (w >= h) {
          ctx.moveTo(-w / 2 + 5, 0); ctx.lineTo(w / 2 - 5, 0);
        } else {
          ctx.moveTo(0, -h / 2 + 5); ctx.lineTo(0, h / 2 - 5);
        }
        ctx.stroke();
      } else if (b.material === 'steel') {
        ctx.fillStyle = 'rgba(30,42,58,0.55)';
        for (const [rx, ry] of [[-w / 2 + 7, -h / 2 + 7], [w / 2 - 7, -h / 2 + 7], [-w / 2 + 7, h / 2 - 7], [w / 2 - 7, h / 2 - 7]]) {
          ctx.beginPath(); ctx.arc(rx, ry, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (b.material === 'glass') {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 5, h / 2 - 5);
        ctx.lineTo(w / 2 - 12, -h / 2 + 5);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSpring(s) {
    const pa = localToWorld(s.a, s.lax, s.lay);
    const pb = localToWorld(s.b, s.lbx, s.lby);
    ctx.save();
    if (s.kind === 'cable') {
      ctx.strokeStyle = '#d8dee9';
      ctx.lineWidth = 3;
    } else {
      ctx.strokeStyle = '#f5b942';
      ctx.lineWidth = 2.5;
    }
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    if (s.kind === 'cable') {
      ctx.lineTo(pb.x, pb.y);
    } else {
      const coils = 7;
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let i = 1; i < coils * 2; i++) {
        const t = i / (coils * 2);
        const off = (i % 2 === 0 ? -1 : 1) * 5;
        ctx.lineTo(pa.x + dx * t + nx * off, pa.y + dy * t + ny * off);
      }
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function draw(state, ui) {
    const dpr = Number(canvas.dataset.dpr || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.skyTop;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    // Sky, hills, ground.
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) ctx.lineTo(x, FIELD.groundY - 120 - Math.sin(x * 0.011) * 46 - Math.sin(x * 0.003) * 30);
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 80) ctx.lineTo(x, FIELD.groundY - 52 - Math.sin(x * 0.017 + 2) * 26);
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundEdge;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 6);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 64) { ctx.moveTo(x, FIELD.groundY + 6); ctx.lineTo(x, FIELD.height); }
    ctx.stroke();

    for (const s of state.springs) drawSpring(s);
    for (const b of state.bodies) {
      if (b.label === 'ground' || b.label === 'wall') continue;
      drawBody(b);
    }

    // The part being dragged, and the plank being aimed, get the accent outline.
    if (ui.dragBody) {
      const b = ui.dragBody;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      if (b.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, b.r + 4, 0, Math.PI * 2); ctx.stroke(); }
      else ctx.strokeRect(-b.w / 2 - 4, -b.h / 2 - 4, b.w + 8, b.h + 8);
      ctx.restore();
    }
    if (ui.ghost) {
      const g = ui.ghost;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.fillStyle = 'rgba(245,185,66,0.35)';
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.restore();
    }
    if (ui.springFrom) {
      const p = ui.springFrom;
      ctx.save();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x1, p.y1);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of state.particles) {
      const t = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, t);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(245,185,66,${(state.flash * 1.4).toFixed(3)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    // The scene's hint, painted in the field so it shows in screenshots too.
    if (state.banner) {
      ctx.font = `600 17px ${FONT}`;
      const w = ctx.measureText(state.banner).width + 30;
      ctx.fillStyle = 'rgba(10,16,28,0.72)';
      ctx.beginPath();
      ctx.roundRect((FIELD.width - w) / 2, 12, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.banner, FIELD.width / 2, 30);
    }
    // Parts counter, bottom left.
    const parts = state.bodies.filter((b) => !b.isStatic).length;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = 'rgba(10,16,28,0.6)';
    ctx.beginPath();
    ctx.roundRect(12, FIELD.height - 40, 128, 28, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${parts} parts in play`, 24, FIELD.height - 25);
  }

  return { draw, toField, resize };
}
