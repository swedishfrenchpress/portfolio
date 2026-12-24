import { foilLayers, followFoil } from './foil.js';
import { playButton } from './play-button.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Name, project, year. A piece named after its project says the name once. */
function fill(caption, asset) {
  caption.querySelector('.caption-title').textContent = asset.title;
  caption.querySelector('.caption-project').textContent = asset.project !== asset.title ? asset.project : '';
  caption.querySelector('.caption-year').textContent = asset.year ?? '';
}

const GAP = 0.06; // between the states of a piece shown side by side, as a share of one state's height
const DRIFT = { x: 0.4, y: 0.08 }; // how the wall moves by itself, in pixels per 60 Hz frame
const FADE = 220; // ms: a touch longer than the viewer takes to fade, in work.css
const REST = 900; // ms it waits after a scroll or a key before it moves by itself again
const pct = (n) => `${(n * 100).toFixed(2)}%`;
const mod = (a, n) => ((a % n) + n) % n;

const picture = (v, alt = '', attrs = '') =>
  `<picture><source type="image/avif" srcset="${v.avif}"><img src="${v.webp}" alt="${esc(alt)}" width="${v.w}" height="${v.h}" decoding="async" ${attrs}></picture>`;

/** A corner radius given as a share of a box's short side, written for a box of this aspect. */
const corner = (share, aspect) => `${pct(share * Math.min(1, 1 / aspect))} / ${pct(share * Math.min(1, aspect))}`;

/** A piece's corners: a phone's on a phone screen, small on anything else, none on a cut-out. */
function cornerOf(a, aspect) {
  if (a.type === 'screen') return aspect < 0.62 ? `10.5% / ${pct(0.105 * aspect)}` : corner(0.03, aspect);
  return a.alpha ? '0' : corner(0.022, aspect);
}

/** What stands inside a piece's box: its still, and over a screen its sheet, seated, with the screen behind as the app leaves it. */
function layers(a, size, { still = a[size], alt = a.alt, attrs = '', sheet = a.sheet } = {}) {
  if (!sheet) return picture(still, alt, attrs);
  const [x, y, w] = sheet.rect;
  const behind = sheet.behind ? picture(sheet.behind[size], alt, attrs) : `${picture(still, alt, attrs)}<span class="dim" style="opacity:${sheet.dim}"></span>`;
  return `${behind}<img class="sheet" alt="" src="${sheet[size].webp}" style="left:${pct(x)};top:${pct(y)};width:${pct(w)}">`;
}

/** A piece whose states go round by themselves ("plays": "always"), unless motion is unwelcome. */
const goesRound = (a, reducedMotion) => Boolean(a.states) && a.plays === 'always' && !reducedMotion;

/** Every state of a piece that goes round, stacked in one box, the first showing. src/grid.js steps it. */
function round(a, size, { alt = '', attrs = '' } = {}) {
  const each = a.states.map((s, i) => picture(s[size], i === 0 ? alt : '', `${attrs}${i === 0 ? ' class="is-on"' : ''}`));
  return `<span class="round">${each.join('')}</span>`;
}

/** Shows the next state of a round once it has arrived; the one before stays under it until it is in. */
function advance(box) {
  const imgs = [...box.querySelectorAll('img')];
  const i = imgs.findIndex((img) => img.classList.contains('is-on'));
  const next = imgs[(i + 1) % imgs.length];
  if (!next.complete || !next.naturalWidth) return; // not here yet: hold this one a beat longer
  imgs[i].classList.remove('is-on');
  next.classList.add('is-on');
}

/**
 * The piece opened: as large as the page allows, never larger than its file. A piece with states
 * shows them all, side by side, or one after another in place if they go round by themselves.
 */
function opened(a, reducedMotion) {
  const still = a.full;
  if (!still) return '';
  const aspect = still.w / still.h;
  const foil = a.hover === 'foil';
  if (a.states && a.plays === 'always') {
    // too many to set side by side: they take turns, or with motion unwelcome the first stands for them
    const inner = reducedMotion ? layers(a, 'full', { still: a.states[0].full, sheet: null }) : round(a, 'full', { alt: a.alt });
    return `<span class="piece" style="--a:${aspect.toFixed(4)};border-radius:${cornerOf(a, aspect)};max-width:${still.w}px">${inner}</span>`;
  }
  if (a.states) {
    const n = a.states.length;
    const whole = n * aspect + (n - 1) * GAP;
    const each = a.states
      .map((s, i) => `<span class="piece${foil ? ' foil' : ''}" style="border-radius:${cornerOf(a, aspect)};aspect-ratio:${still.w}/${still.h}">${layers(a, 'full', { still: s.full, alt: i === 0 ? a.alt : '', sheet: null })}${foil ? foilLayers(s.full.webp) : ''}</span>`)
      .join('');
    return `<span class="states" style="--a:${whole.toFixed(4)};max-width:${Math.round(whole * still.h)}px;gap:${pct(GAP / whole)}">${each}</span>`;
  }
  const style = [`--a:${aspect.toFixed(4)}`, `border-radius:${cornerOf(a, aspect)}`];
  if (a.video) {
    const film = `<video src="${a.video.full}" poster="${still.webp}" playsinline disablepictureinpicture muted loop ${reducedMotion ? '' : 'autoplay'} aria-label="${esc(a.alt)}"></video>`;
    return `<span class="piece" style="${style.join(';')}">${film}</span>`;
  }
  style.push(`max-width:${still.w}px`);
  if (a.type === 'icon') style.push(`--fill:${Math.min(0.6, Math.max(0.42, 0.84 * (a.size ?? 0.5))).toFixed(2)}`);
  return `<span class="piece${foil ? ' foil' : ''}" style="${style.join(';')}">${layers(a, 'full')}${foil ? foilLayers(still.webp) : ''}</span>`;
}

/* ---------------------------------------------------------------- the wall */

/**
 * How a piece sits in its tile. Films, renders and photos fill it. A UI screen, a cut-out, a mark
 * and an empty slot stand on a grey card with room around them. A piece that is almost white is
 * printed onto the grey, so its own white reads as the card.
 */
function kindOf(a) {
  if (a.placeholder) return 'slot';
  if (a.type === 'screen') return 'screen';
  if (a.alpha || a.type === 'icon') return 'cutout';
  const c = a.color;
  if (c && [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16), 0) / 3 >= 240) return 'pale';
  return 'fill';
}

/** A tile's natural width for a row of height h, and how much it may grow to close a row. */
function natural(a, h) {
  const aspect = a.placeholder ? a.w / a.h : a.tile.w / a.tile.h;
  switch (kindOf(a)) {
    case 'screen':
      return { w: Math.max(0.72 * h, 0.8 * h * aspect + 0.34 * h), flex: 0.5 };
    case 'cutout':
      return { w: Math.min(1.9 * h, Math.max(0.8 * h, 0.72 * h * aspect + 0.3 * h)), flex: 0.5 };
    case 'slot':
      return { w: Math.min(2 * h, h * aspect), flex: 0.5 };
    default:
      return { w: h * Math.min(2.1, Math.max(0.5, aspect)), flex: 0 };
  }
}

/**
 * Lays every piece into rows of one height and one length, so the block they make can repeat in
 * both directions with no seam: an endless wall. Pieces are dealt in manifest order to whichever
 * row is shortest, so the first ones open the view and a project's run of work spreads over rows.
 * The block is always larger than the window by a tile, so no piece is ever on screen twice.
 */
function layout(assets, vw, vh) {
  let h = Math.round(Math.max(132, Math.min(300, vh * 0.3)));
  for (;;) {
    const gap = Math.max(8, Math.round(h * 0.07));
    const pitch = h + gap;
    const tiles = assets.map((a) => ({ a, ...natural(a, h) }));
    const total = tiles.reduce((s, t) => s + t.w + gap, 0);
    const widest = Math.max(...tiles.map((t) => t.w));
    // tall enough to never show a row twice, long enough to never show a piece twice, and about 1.7 times as long as tall
    const fewest = Math.ceil((vh + pitch) / pitch);
    const most = Math.floor(total / (vw + widest + gap));
    if (most < fewest && h < vh) {
      h = Math.ceil(h * 1.05); // too few pieces to fill this window at this size: make them larger
      continue;
    }
    const rows = Math.max(fewest, Math.min(most, Math.round(Math.sqrt(total / (1.7 * pitch)))));
    const lines = Array.from({ length: rows }, () => ({ w: 0, tiles: [] }));
    for (const t of tiles) {
      const line = lines.reduce((m, l) => (l.w < m.w ? l : m));
      line.tiles.push(t);
      line.w += t.w + gap;
    }
    const span = Math.round(total / rows);
    // close each row to the block's length: cards take up the slack first, then every tile shares it
    for (const line of lines) {
      let slack = span - line.w;
      const cards = line.tiles.filter((t) => t.flex > 0);
      if (slack > 0 && cards.length) {
        const room = cards.reduce((s, t) => s + t.w * t.flex, 0);
        const k = Math.min(1, slack / room);
        for (const t of cards) t.w += t.w * t.flex * k;
        slack -= room * k;
      }
      const sum = line.tiles.reduce((s, t) => s + t.w, 0);
      const k = (sum + slack) / sum;
      let x = 0;
      for (const t of line.tiles) {
        t.w *= k;
        t.x = x;
        x += t.w + gap;
      }
    }
    lines.forEach((line, r) => line.tiles.forEach((t) => (t.y = r * pitch)));
    return { h, gap, pitch, bw: span, bh: rows * pitch, tiles: lines.flatMap((l) => l.tiles) };
  }
}

/** What a tile holds. Films are added when they come into view; a piece that goes round steps through its states. */
function face(a, kind, radius, reducedMotion) {
  if (kind === 'slot') return '';
  if (kind === 'fill' && goesRound(a, reducedMotion)) return round(a, 'tile', { attrs: 'loading="lazy" draggable="false"' });
  const still = picture(a.tile, '', 'loading="lazy" draggable="false"');
  if (kind === 'screen' || kind === 'cutout') {
    const aspect = a.tile.w / a.tile.h;
    const inner = a.sheet ? layers(a, 'tile', { alt: '', attrs: 'loading="lazy" draggable="false"' }) : still;
    if (a.hover === 'foil') return `<span class="inset foil" style="--a:${aspect.toFixed(4)}">${inner}${foilLayers(a.tile.webp)}</span>`;
    return `<span class="inset" style="--a:${aspect.toFixed(4)};border-radius:${cornerOf(a, aspect)}">${inner}</span>`;
  }
  return still;
}

function tileHtml(t, radius, reducedMotion) {
  const a = t.a;
  const kind = kindOf(a);
  const label = [a.title, a.project !== a.title && a.project, a.year].filter(Boolean).join(', ');
  const attrs = a.placeholder ? 'aria-hidden="true" tabindex="-1" disabled' : `type="button" aria-label="${esc(label)}"`;
  return `<button class="tile is-${kind}" data-id="${esc(a.id)}" ${attrs} style="width:${t.w.toFixed(1)}px;height:${t.h}px;border-radius:${radius}px">${face(a, kind, radius, reducedMotion)}</button>`;
}

/**
 * Every piece on one wall that has no edge. It drifts slowly by itself, unless motion is unwelcome;
 * drag, scroll or use the arrow keys to move across it. A piece opens on its own page.
 */
export function createGrid({ root, viewer, assets, ui, reducedMotion }) {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const media = viewer.querySelector('.viewer-media');
  root.hidden = false;
  root.tabIndex = -1;
  root.setAttribute('aria-label', 'All work');

  let wall = null;
  let els = [];
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let frame = 0;
  let last = 0; // when the last frame ran, so the wall slows by time and not by frames
  let drift = 0; // 0 still, 1 moving by itself at full pace
  let heading = 1; // which way it drifts across: the way it was last thrown
  let touchedAt = 0; // the last scroll or key
  let tabbed = false; // someone is on a tile by keyboard: hold still for them
  let openedByKey = false;
  let resting = false; // the mouse is on a piece: hold it still, it is about to be clicked
  let playing = null; // the tile film that the opened one carried on from
  let afterFade = 0; // what waits until the viewer has faded in, or out

  function build() {
    const vw = root.clientWidth;
    const vh = root.clientHeight;
    const keep = wall && { fx: x / wall.bw, fy: y / wall.bh };
    wall = { ...layout(assets, vw, vh), vw, vh };
    const radius = Math.round(wall.h * 0.045);
    wall.tiles.forEach((t) => (t.h = wall.h));
    stopRounds();
    root.innerHTML = wall.tiles.map((t) => tileHtml(t, radius, reducedMotion)).join('');
    els = [...root.children];
    els.forEach((el, i) => (el._t = wall.tiles[i]));
    // open with the first pieces in view and the wall plainly cut at every edge
    if (keep) {
      x = keep.fx * wall.bw;
      y = keep.fy * wall.bh;
    } else {
      x = -Math.round(wall.h * 0.55);
      y = -Math.round(wall.h * 0.42);
    }
    films.disconnect();
    els.forEach((el) => el._t.a.video && films.observe(el));
    rounds.disconnect();
    els.forEach((el) => el.querySelector('.round') && rounds.observe(el));
    place();
  }

  /** Where a tile stands in the window now, brought round the wall. */
  function at(t) {
    const { bw, bh, h } = wall;
    return { px: mod(t.x - x + t.w, bw) - t.w, py: mod(t.y - y + h, bh) - h };
  }

  /** Each tile at its place on the wall, brought round to the window: never twice, never a seam. */
  function place() {
    for (const el of els) {
      const { px, py } = at(el._t);
      el.style.transform = `translate3d(${px.toFixed(2)}px,${py.toFixed(2)}px,0)`;
    }
  }

  function tick() {
    frame = 0;
    const now = performance.now();
    const s = Math.min(4, Math.max(0, now - last) / 16.67); // this frame's length, in 60 Hz frames
    last = now;
    if (!drag && (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05)) {
      x += vx * s;
      y += vy * s;
      vx *= 0.94 ** s;
      vy *= 0.94 ** s;
    } else {
      vx = vy = 0;
    }
    // left alone, the wall drifts: it eases off for a hand on it, a keyboard or an open piece,
    // and comes to rest under a mouse
    const free = !reducedMotion && !drag && !tabbed && !resting && !viewer.open && now - touchedAt > REST;
    drift += ((free ? 1 : 0) - drift) * (1 - 0.95 ** s);
    if (drag || viewer.open) drift = 0;
    x += DRIFT.x * heading * drift * s;
    y += DRIFT.y * drift * s;
    if (vx || vy || drift > 0.001) place();
    if (!reducedMotion || (!drag && (vx || vy))) frame = requestAnimationFrame(tick);
  }
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  function nudge(dx, dy) {
    x += dx;
    y += dy;
    if (dx) heading = Math.sign(dx);
    touchedAt = performance.now();
    ui.touched();
    place();
    wake();
  }

  /** Bring a piece to the middle of the window, at once. */
  function show(id) {
    const el = els.find((e) => e._t.a.id === id);
    if (!el) return;
    const t = el._t;
    const { bw, bh } = wall;
    // the nearest way round to it
    const tx = t.x - (root.clientWidth - t.w) / 2;
    const ty = t.y - (root.clientHeight - wall.h) / 2;
    const x1 = x + (mod(tx - x + bw / 2, bw) - bw / 2);
    const y1 = y + (mod(ty - y + bh / 2, bh) - bh / 2);
    vx = vy = 0;
    x = x1;
    y = y1;
    place();
  }

  /* ---- films play while they are on screen, unless motion is unwelcome ---- */
  const films = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const a = target._t.a;
        let v = target.querySelector('video');
        if (isIntersecting && !reducedMotion) {
          if (!v) {
            v = document.createElement('video');
            Object.assign(v, { src: a.video.preview, muted: true, loop: true, playsInline: true, autoplay: true });
            v.setAttribute('aria-hidden', 'true');
            v.addEventListener('playing', () => v.classList.add('is-on'), { once: true });
            target.append(v);
          }
          v.play().catch(() => {});
        } else if (v) {
          v.pause();
        }
      }
    },
    { root, rootMargin: '10%' },
  );

  /* ---- a piece that goes round steps through its states while it is on screen ---- */
  const turning = new Map(); // a round's box, and the timer stepping it
  const startRound = (box, hold) => turning.has(box) || turning.set(box, setInterval(() => advance(box), hold * 1000));
  const stopRound = (box) => {
    clearInterval(turning.get(box));
    turning.delete(box);
  };
  const stopRounds = () => [...turning.keys()].forEach(stopRound);
  const rounds = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const box = target.querySelector('.round');
        if (!box) continue;
        if (isIntersecting) startRound(box, target._t.a.hold);
        else stopRound(box);
      }
    },
    { root },
  );

  /* ---- drag, with a little momentum on release ---- */
  const WINDOW = 100; // the release speed is read over this many milliseconds of the drag, not one event
  let drag = null;
  let moved = false;
  let caught = false; // the press stopped a wall in flight: that is all it does
  const onDown = (e) => {
    if (e.button !== 0) return;
    // a second finger on the wall is ignored: the first one keeps the drag. A mouse always starts afresh,
    // since its release can land outside the wall before a drag has captured it.
    if (drag && drag.touch && e.pointerType === 'touch') return;
    const now = performance.now();
    drag = { id: e.pointerId, touch: e.pointerType === 'touch', x: e.clientX, y: e.clientY, t: now, trail: [{ x: e.clientX, y: e.clientY, t: now }] };
    moved = false;
    caught = Math.hypot(vx, vy) > 1;
    vx = vy = 0;
  };
  const onMove = (e) => {
    tabbed = false;
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) {
      moved = true;
      root.setPointerCapture(e.pointerId);
      root.classList.add('is-dragging');
      ui.touched();
    }
    const now = performance.now();
    x -= dx;
    y -= dy;
    Object.assign(drag, { x: e.clientX, y: e.clientY, t: now });
    drag.trail.push({ x: e.clientX, y: e.clientY, t: now });
    while (drag.trail.length > 2 && now - drag.trail[0].t > WINDOW) drag.trail.shift();
    place();
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now();
    if (!moved || now - drag.t > 80 || reducedMotion || e.type === 'pointercancel') {
      vx = vy = 0; // held still before letting go, or taken over by the phone: no throw
    } else {
      // the speed over the last stretch of the drag, in pixels per 60 Hz frame, so one hurried event can't fling the wall
      const first = drag.trail.find((p) => now - p.t <= WINDOW) ?? drag.trail[0];
      const span = Math.max(16, drag.t - first.t);
      vx = (-(drag.x - first.x) / span) * 16.67;
      vy = (-(drag.y - first.y) / span) * 16.67;
      if (Math.abs(vx) > 0.5) heading = Math.sign(vx);
    }
    drag = null;
    root.classList.remove('is-dragging');
    wake();
  };
  const onWheel = (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? root.clientHeight : 1;
    nudge(e.deltaX * unit, e.deltaY * unit);
  };
  const onKey = (e) => {
    const step = wall.pitch;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d || e.altKey || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    vx = vy = 0;
    nudge(...d); // a key steps the wall at once: it is pressed again and again, and never waits on a glide
  };

  const onClick = (e) => {
    if (moved || caught) return; // the end of a drag, or a hand stopping the wall, not a click
    const el = e.target.closest('[data-id]');
    if (el && !el.disabled) open(el.dataset.id, e.detail === 0);
  };
  // tabbing to a tile brings it into view at once, and only when it is not in view already
  const onFocus = (e) => {
    const el = e.target.closest('[data-id]');
    if (!el || !e.target.matches(':focus-visible')) return;
    tabbed = true;
    const { px, py } = at(el._t);
    const inView = px >= 0 && py >= 0 && px + el._t.w <= root.clientWidth && py + wall.h <= root.clientHeight;
    if (!inView) show(el.dataset.id);
  };
  // the caption stays through the gaps between tiles, so it does not blink on the way to the next piece
  const onOver = (e) => {
    if (e.pointerType === 'touch' || (drag && moved)) return; // a finger opens a piece, it does not hover
    const el = e.target.closest('[data-id]');
    if (!el) return;
    resting = true;
    ui.hover(el.disabled ? null : byId.get(el.dataset.id) || null);
  };
  const onBlur = () => (tabbed = false);
  const onLeave = () => {
    resting = false;
    ui.hover(null);
  };
  // focusing a tile would scroll the clipped wall to it; the wall moves by its own offsets instead
  const onScroll = () => {
    root.scrollTop = 0;
    root.scrollLeft = 0;
  };

  /**
   * Starts an opened film at the moment its tile was showing, under that very frame until its own
   * is ready, so opening is one film getting bigger. With no film on the tile yet, it starts from
   * the still the tile shows instead.
   */
  function carryOn(film, a) {
    if (!playing || playing.readyState < 2) {
      film.currentTime = a.video.posterTime;
      return;
    }
    const frame = document.createElement('canvas');
    frame.width = playing.videoWidth;
    frame.height = playing.videoHeight;
    frame.getContext('2d').drawImage(playing, 0, 0);
    film.poster = frame.toDataURL('image/jpeg', 0.9);
    film.currentTime = playing.currentTime;
  }

  /** `instant` is for the keyboard and for links, which never wait on a fade. */
  function open(id, instant = false) {
    const a = byId.get(id);
    if (!a || a.placeholder) return false;
    if (!viewer.open) openedByKey = tabbed;
    clearTimeout(afterFade);
    // the piece should be in view when it closes, but the wall must not be seen jumping there
    const tile = els.find((el) => el._t.a.id === id)._t;
    const { px, py } = at(tile);
    const inView = px + tile.w > 0 && px < root.clientWidth && py + wall.h > 0 && py < root.clientHeight;
    if (!inView) {
      if (instant || viewer.open) show(id);
      else afterFade = setTimeout(() => show(id), FADE);
    }
    viewer.toggleAttribute('data-instant', instant);
    const was = media.querySelector('.round');
    if (was) stopRound(was);
    media.innerHTML = opened(a, reducedMotion);
    const film = media.querySelector('video');
    if (film) {
      film.muted = true; // the attribute alone does not hold for markup set from a string
      playing = reducedMotion ? null : els.find((el) => el._t.a.id === id).querySelector('video');
      if (!reducedMotion) carryOn(film, a);
      film.after(playButton(film));
    }
    const box = media.querySelector('.round');
    if (box) startRound(box, a.hold);
    fill(viewer.querySelector('.caption'), a);
    if (!viewer.open) viewer.showModal();
    // grow from the tile, or from the middle when it was opened from elsewhere
    const r = root.getBoundingClientRect();
    media.style.transformOrigin = inView
      ? `${r.left + px + tile.w / 2 - media.offsetLeft}px ${r.top + py + wall.h / 2 - media.offsetTop}px`
      : '';
    ui.focus(a);
    return true;
  }

  const onViewer = (e) => {
    if (e.target === viewer || e.target === media || e.target.closest('[data-close]')) {
      viewer.toggleAttribute('data-instant', e.detail === 0);
      viewer.close();
    }
  };
  const onCancel = () => viewer.setAttribute('data-instant', ''); // Escape
  const onClose = () => {
    if (viewer.open) return; // reopened on another piece before this event arrived
    const box = media.querySelector('.round');
    if (box) stopRound(box);
    clearTimeout(afterFade);
    const film = media.querySelector('video');
    film?.pause();
    if (film && playing?.isConnected) playing.currentTime = film.currentTime; // and the tile carries on from it
    playing = null;
    const clear = () => (media.innerHTML = '');
    if (viewer.hasAttribute('data-instant')) clear();
    else afterFade = setTimeout(clear, FADE); // the piece stays while the page fades
    ui.blur();
    root.querySelector(`[data-id="${CSS.escape(location.hash.slice(1))}"]`)?.focus({ preventScroll: true });
    tabbed = openedByKey; // the focus just given back is not someone tabbing
  };

  let resizeTimer = 0;
  const resize = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // a phone's bars sliding in and out only change the height a little: a wall that still
      // covers the window stays, rather than start every film again
      const still = root.clientWidth === wall.vw && Math.abs(root.clientHeight - wall.vh) < 140 && wall.bh >= root.clientHeight + wall.pitch;
      if (still) place();
      else build();
    }, 120);
  });

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  root.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('keydown', onKey);
  root.addEventListener('click', onClick);
  root.addEventListener('focusin', onFocus);
  root.addEventListener('focusout', onBlur);
  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('scroll', onScroll);
  viewer.addEventListener('click', onViewer);
  viewer.addEventListener('cancel', onCancel);
  viewer.addEventListener('close', onClose);
  const unfollow = [followFoil(root, () => Boolean(drag && moved)), followFoil(media)];
  build();
  resize.observe(root);
  wake();

  return {
    focus: open,
    blur: () => viewer.open && viewer.close(),
    destroy() {
      if (viewer.open) viewer.close();
      cancelAnimationFrame(frame);
      films.disconnect();
      rounds.disconnect();
      stopRounds();
      resize.disconnect();
      clearTimeout(resizeTimer);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('keydown', onKey);
      root.removeEventListener('click', onClick);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('focusout', onBlur);
      root.removeEventListener('pointerover', onOver);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('scroll', onScroll);
      viewer.removeEventListener('click', onViewer);
      viewer.removeEventListener('cancel', onCancel);
      viewer.removeEventListener('close', onClose);
      clearTimeout(afterFade);
      media.innerHTML = '';
      unfollow.forEach((stop) => stop());
      root.innerHTML = '';
      root.hidden = true;
    },
  };
}
