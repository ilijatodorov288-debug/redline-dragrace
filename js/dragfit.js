/*
 * Dragging a part off the list and onto the engine. The list is left of the engine, so where the list
 * has to scroll, a sideways pull starts a drag and an up or down swipe scrolls it.
 */
(function (G) {
  'use strict';
  const START = 9; // px of travel before a press becomes a drag or a scroll

  // A screen point in an element's own pixels, undoing the stage's scale and quarter turn.
  function local(el, clientX, clientY) {
    const b = el.getBoundingClientRect(), k = G.UI.scale;
    return G.UI.rotated ? { x: (clientY - b.top) / k, y: (b.right - clientX) / k } : { x: (clientX - b.left) / k, y: (clientY - b.top) / k };
  }

  /*
   * root: element holding the cards (marked data-drag); stage: the element the ghost floats in.
   * o: { begin(card) -> info or null, move(info, clientX, clientY) -> over target, end(info, over) }
   * A press that does not move stays an ordinary click.
   */
  function bind(root, stage, o) {
    let drag = null, swallow = false;

    const ghostFor = (card) => {
      const ghost = document.createElement('div');
      ghost.className = 'ghost';
      const art = card.querySelector('canvas');
      const copy = document.createElement('canvas');
      copy.width = art.width;
      copy.height = art.height;
      copy.getContext('2d').drawImage(art, 0, 0);
      const name = document.createElement('b');
      name.textContent = card.dataset.name;
      ghost.append(copy, name);
      stage.append(ghost);
      return ghost;
    };

    const finish = (over) => {
      const d = drag;
      drag = null;
      if (!d) return;
      // The click that trails a drag or a swipe is not a tap on the card.
      swallow = !!d.mode;
      d.card.classList.remove('lifted');
      if (d.ghost) d.ghost.remove();
      if (d.mode === 'drag') o.end(d.info, over);
    };

    root.addEventListener('click', (e) => {
      if (!swallow) return;
      swallow = false;
      e.stopPropagation();
    }, true);

    root.addEventListener('pointerdown', (e) => {
      swallow = false;
      const card = e.target.closest('[data-drag]');
      if (!card || drag) return;
      const p = local(stage, e.clientX, e.clientY);
      const list = card.closest('.scroll');
      drag = { id: e.pointerId, card, list, x: p.x, y: p.y, top: list ? list.scrollTop : 0, mode: '', ghost: null, info: null, over: false };
    });

    addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      // The list was redrawn under the finger.
      if (!drag.card.isConnected) { finish(false); return; }
      const p = local(stage, e.clientX, e.clientY);
      const dx = p.x - drag.x, dy = p.y - drag.y;
      if (!drag.mode) {
        if (Math.hypot(dx, dy) < START) return;
        // A list with nothing to scroll gives up the part in any direction.
        const scrolls = !!drag.list && drag.list.scrollHeight > drag.list.clientHeight + 1;
        drag.mode = !scrolls || Math.abs(dx) > Math.abs(dy) * 0.8 ? 'drag' : 'scroll';
        if (drag.mode === 'drag') {
          drag.info = o.begin(drag.card);
          if (!drag.info) { drag = null; return; }
          drag.ghost = ghostFor(drag.card);
          drag.card.classList.add('lifted');
        }
      }
      if (drag.mode === 'scroll') { if (drag.list) drag.list.scrollTop = drag.top - dy; return; }
      // Held just above the finger, so the thumb does not cover what is being aimed. Near the top
      // edge it hangs below instead, to stay on the screen.
      drag.ghost.style.transform = `translate(${p.x}px, ${p.y > 92 ? p.y - 34 : p.y + 52}px) translate(-50%, -50%)`;
      drag.over = o.move(drag.info, e.clientX, e.clientY);
      drag.ghost.classList.toggle('over', drag.over);
    });

    addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) finish(drag.over); });
    addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) finish(false); });
    return { get busy() { return !!drag && drag.mode === 'drag'; } };
  }

  G.DRAGFIT = { bind, local };
})(window.G);
