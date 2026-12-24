/**
 * Holographic foil, for a piece whose manifest entry says `"hover": "foil"` (the IMF tag): under a
 * mouse the piece tilts toward the pointer, a sheen of colour slides across the metal and a glint
 * follows the pointer, as the tag does on internet-mint-finder (src/components/brand.rs and
 * .brand-tag in style/main.css). Both layers are masked to the piece's own shape. When the pointer
 * leaves, the light glides home.
 */

/** The two layers laid over a foil piece's still, masked to that still. Each holds the light it moves. */
export function foilLayers(url) {
  const mask = `--mask:url('${url}')`;
  return `<span class="foil-holo" aria-hidden="true" style="${mask}"><span class="foil-sheen"></span></span><span class="foil-glint" aria-hidden="true" style="${mask}"><span class="foil-spot"></span><span class="foil-streak"></span></span>`;
}

/** Where the light rests with no pointer on the piece, as fractions of its box. The CSS seats it there. */
export const FOIL_REST = { x: 0.28, y: 0.18 };

/** Where the light falls for a pointer at (x, y), as fractions of the piece's box. */
export function foilLight(x, y) {
  return { x, y, rx: (0.5 - y) * 16, ry: (x - 0.5) * 20 };
}

/**
 * Follows the mouse over every `.foil` inside `container`. Touch is left alone: a finger on the
 * wall is starting a drag. `busy` says when the pointer is doing something else, such as dragging.
 * Everything that moves is moved by its transform alone, so the compositor carries the glide and
 * nothing is repainted: the tilt on the piece, the colour and the glint on their own layers.
 */
export function followFoil(container, busy = () => false) {
  let live = null;
  const LIGHTS = ['.foil-sheen', '.foil-spot', '.foil-streak'];

  const rest = (el) => {
    el.classList.remove('is-live');
    el.style.removeProperty('transform');
    for (const sel of LIGHTS) el.querySelector(sel)?.style.removeProperty('transform');
  };

  /** Each light moved from where it rests to where the pointer puts it, in the piece's own pixels. */
  const shine = (el, l) => {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const dx = (l.x - FOIL_REST.x) * w;
    const dy = (l.y - FOIL_REST.y) * h;
    const move = { '.foil-sheen': [2 * dx, -2 * dy], '.foil-spot': [dx, dy], '.foil-streak': [1.6 * dx, 0] };
    for (const sel of LIGHTS) {
      const node = el.querySelector(sel);
      if (node) node.style.transform = `translate3d(${move[sel][0].toFixed(1)}px,${move[sel][1].toFixed(1)}px,0)`;
    }
  };

  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    const el = busy() ? null : e.target.closest?.('.foil');
    if (live && live !== el) rest(live);
    live = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const l = foilLight(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    el.classList.add('is-live');
    el.style.transform = `perspective(700px) rotateX(${l.rx.toFixed(2)}deg) rotateY(${l.ry.toFixed(2)}deg)`;
    shine(el, l);
  };
  const onLeave = () => {
    if (live) rest(live);
    live = null;
  };

  container.addEventListener('pointermove', onMove);
  container.addEventListener('pointerleave', onLeave);
  return () => {
    onLeave();
    container.removeEventListener('pointermove', onMove);
    container.removeEventListener('pointerleave', onLeave);
  };
}
