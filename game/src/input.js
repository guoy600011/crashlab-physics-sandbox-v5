// Pointer and keyboard input for the sandbox tools. The current tool decides what
// a press does: Move drags a part (release throws it), Plank aims by dragging (the
// renderer shows the ghost), Spring joins two clicked parts, Bomb and Erase act on
// the click, and Crate / Ball / Wheel drop a part where the press lands. Keys:
// Space pauses, G flips gravity, C clears every loose part.

export const ACTION_PAUSE = 1;
export const ACTION_GRAVITY = 2;
export const ACTION_CLEAR = 4;

export function createInput(canvas, toField, world, getTool, announce) {
  const ui = { ghost: null, dragBody: null, springFrom: null };
  let drag = null; // {body, dx, dy, lastX, lastY, vx, vy}
  let aim = null; // plank start point
  let springFirst = null; // {body, x, y}
  let actions = 0;

  function localPoint(body, x, y) {
    const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    const dx = x - body.x, dy = y - body.y;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  function down(event) {
    const p = toField(event.clientX, event.clientY);
    const tool = getTool();
    canvas.setPointerCapture(event.pointerId);
    if (tool === 'move') {
      const body = world.bodyAt(p.x, p.y);
      if (body && !body.isStatic) {
        drag = { body, dx: body.x - p.x, dy: body.y - p.y, lastX: p.x, lastY: p.y, vx: 0, vy: 0 };
        ui.dragBody = body;
      }
    } else if (tool === 'box') {
      world.addBox(p.x, p.y, 46, 46, { material: 'wood' });
    } else if (tool === 'ball') {
      world.addCircle(p.x, p.y, 20, { material: 'rubber' });
    } else if (tool === 'wheel') {
      world.addCircle(p.x, p.y, 23, { material: 'steel' });
    } else if (tool === 'plank') {
      aim = p;
    } else if (tool === 'spring') {
      const body = world.bodyAt(p.x, p.y);
      if (body && !springFirst) {
        springFirst = { body, x: p.x, y: p.y };
        ui.springFrom = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
        announce('Spring: now click the part to join it to');
      } else if (body && springFirst && body !== springFirst.body) {
        world.addSpring(springFirst.body, body, localPoint(springFirst.body, springFirst.x, springFirst.y), localPoint(body, p.x, p.y), { stiffness: 80, damping: 4 });
        springFirst = null;
        ui.springFrom = null;
        announce('Spring fitted');
      }
    } else if (tool === 'bomb') {
      world.explode(p.x, p.y);
      announce('Boom');
    } else if (tool === 'erase') {
      const body = world.bodyAt(p.x, p.y);
      if (body && body.label !== 'ground' && body.label !== 'wall') {
        world.removeBody(body);
        announce('Part removed');
      }
    }
  }

  function move(event) {
    const p = toField(event.clientX, event.clientY);
    if (drag) {
      drag.vx = (p.x - drag.lastX) * 60;
      drag.vy = (p.y - drag.lastY) * 60;
      drag.lastX = p.x; drag.lastY = p.y;
      drag.body.x = p.x + drag.dx;
      drag.body.y = p.y + drag.dy;
      drag.body.vx = 0; drag.body.vy = 0; drag.body.va = 0;
    } else if (aim) {
      const dx = p.x - aim.x, dy = p.y - aim.y;
      const len = Math.max(28, Math.min(340, Math.hypot(dx, dy)));
      const angle = Math.atan2(dy, dx);
      ui.ghost = { x: aim.x + Math.cos(angle) * len / 2, y: aim.y + Math.sin(angle) * len / 2, w: len, h: 16, angle };
    } else if (springFirst) {
      ui.springFrom = { x1: springFirst.x, y1: springFirst.y, x2: p.x, y2: p.y };
    }
  }

  function up(event) {
    const p = toField(event.clientX, event.clientY);
    if (drag) {
      drag.body.vx = Math.max(-900, Math.min(900, drag.vx));
      drag.body.vy = Math.max(-900, Math.min(900, drag.vy));
      drag = null;
      ui.dragBody = null;
    } else if (aim && ui.ghost) {
      const g = ui.ghost;
      world.addBox(g.x, g.y, g.w, g.h, { material: 'wood', angle: g.angle });
      aim = null;
      ui.ghost = null;
    } else if (aim) {
      aim = null;
    }
    void p;
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') { actions |= ACTION_PAUSE; event.preventDefault(); }
    else if (event.code === 'KeyG') actions |= ACTION_GRAVITY;
    else if (event.code === 'KeyC') actions |= ACTION_CLEAR;
  });

  return {
    ui,
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
