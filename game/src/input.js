// CrashLab — pointer input: the toolbar (tool picks and scene rebuilds) and
// the field tools. Move drags a body on a pointer spring; Crate / Plank /
// Ball / Wheel drop that part at the click; Spring joins two clicked
// bodies; Bomb detonates at the click; Erase removes the clicked body.

import { SPAWNS } from './config.js';
import { toolbarLayout, TOOLBAR_H } from './render.js';
import { addBox, addCircle, addSpring, bodyAt, explode, removeBody, removeSpring, wakeBody } from './world.js';

const DRAG_STIFFNESS = 240;
const DRAG_DAMPING = 22;
const JOIN_STIFFNESS = 260;
const JOIN_DAMPING = 2.5;

export function createInput(canvas, world, ui, hooks) {
  const { onScene } = hooks;
  let dragSpring = null;
  let springFirst = null; // { body, lx, ly } waiting for the second click

  function endDrag() {
    if (dragSpring) {
      removeSpring(world, dragSpring);
      dragSpring = null;
    }
  }

  function fieldAction(p) {
    if (ui.tool === 'move') {
      const b = bodyAt(world, p.x, p.y);
      if (b && !b.isStatic) {
        wakeBody(b);
        const l = { x: p.x - b.x, y: p.y - b.y };
        // Store the grab point in the body's local frame.
        const c = Math.cos(b.angle), s = Math.sin(b.angle);
        const local = { x: l.x * c + l.y * s, y: -l.x * s + l.y * c };
        dragSpring = addSpring(world, null, b, { x: p.x, y: p.y }, local, DRAG_STIFFNESS, DRAG_DAMPING, 0);
      }
    } else if (ui.tool === 'bomb') {
      explode(world, p.x, p.y);
    } else if (ui.tool === 'erase') {
      const b = bodyAt(world, p.x, p.y);
      if (b) removeBody(world, b);
    } else if (ui.tool === 'spring') {
      const b = bodyAt(world, p.x, p.y);
      if (!b) { springFirst = null; return; }
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      const dx = p.x - b.x, dy = p.y - b.y;
      const local = { x: dx * c + dy * s, y: -dx * s + dy * c };
      if (!springFirst) {
        springFirst = { body: b, local };
      } else if (springFirst.body !== b) {
        wakeBody(springFirst.body);
        wakeBody(b);
        addSpring(world, springFirst.body, b, springFirst.local, local, JOIN_STIFFNESS, JOIN_DAMPING);
        springFirst = null;
      }
    } else if (SPAWNS[ui.tool]) {
      const spec = SPAWNS[ui.tool];
      if (spec.kind === 'box') addBox(world, spec.material, p.x, p.y, spec.w, spec.h);
      else addCircle(world, spec.material, p.x, p.y, spec.r);
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = ui.toLogical(event.clientX, event.clientY);
    if (p.y < TOOLBAR_H) {
      const layout = toolbarLayout();
      for (const btn of layout.tools) {
        if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
          ui.tool = btn.id;
          springFirst = null;
          return;
        }
      }
      for (const btn of layout.scenes) {
        if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
          onScene(btn.id);
          return;
        }
      }
      return;
    }
    fieldAction(p);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragSpring) return;
    const p = ui.toLogical(event.clientX, event.clientY);
    dragSpring.ax = p.x;
    dragSpring.ay = p.y;
  });

  window.addEventListener('pointerup', endDrag);
  window.addEventListener('blur', endDrag);

  return { endDrag };
}
