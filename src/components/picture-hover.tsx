"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

// Wrap a list or a block of prose in <PictureHover> and any link inside it
// marked data-picture="/pictures/x.webp" shows that picture on hover. The
// picture hangs off the cursor: it trails it, swings as it moves sideways,
// and arcs out of the cursor point on the way in and back into it on the way
// out. Mouse and keyboard only: touch devices never load a picture.
//
// Two cases get a still card instead, sitting over the middle of the link:
// keyboard focus, which shows and hides it at once, and reduced motion, which
// fades it.

const WIDTH = 300;
const HEIGHT = 200;
// Space between the picture and the link being hovered.
const GAP = 14;
// Never closer than this to the edge of the window.
const EDGE = 24;
// The card rests at a slight angle, a different one for each picture, in
// degrees. Swapping pictures eases it from one angle to the next.
const TILTS = [-4, 3, -2, 5, -3, 2, -5, 4];
// Coming off a link waits this long before putting the card away, so crossing
// the gap to the next link swaps the picture instead of dropping it and
// bringing it back. Leaving the whole block does not wait.
const LINGER_MS = 150;

// The trail. Follow rates are per second: tight when the pointer is slow,
// loose once it reaches FAST_POINTER px/s, so quick moves leave the card behind.
const FOLLOW_TIGHT = 50;
const FOLLOW_LOOSE = 8;
const FAST_POINTER = 2000;
// The swing. Sideways speed tips the card up to MAX_LEAN degrees and a
// lightly damped spring rights it again.
const LEAN_PER_SPEED = 0.012;
const MAX_LEAN = 14;
const SWING_STIFFNESS = 320;
const SWING_DAMPING = 16;
// The arc. The card leaves the cursor point small and turned, and bows out
// sideways and upwards on its way to rest.
const START_SCALE = 0.1;
const START_TURN = 8;
const BOW_SIDE = 72;
const BOW_LIFT = 32;

/** A spring described the way it is judged by eye: how long it seems to take,
    and how far it overshoots (0 for none). The same maths Motion uses. */
function spring(duration: number, bounce: number) {
  const root = (2 * Math.PI) / (duration * 1.2);
  return { stiffness: root * root, damping: 2 * (1 - bounce) * root };
}

// Out with a little bounce; back in twice as fast and without one, so the
// card is never in the way of what the reader moved on to.
const POP = spring(0.4, 0.24);
const TUCK = spring(0.2, 0);
// Longest step a spring is advanced by in one go, in seconds.
const SPRING_SLICE = 0.004;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function createMotion() {
  return {
    shown: false,
    // Fully put away, so the next showing starts fresh at the cursor.
    gone: true,
    // Sitting still over the link instead of hanging off the cursor.
    pinned: false,
    // Shown by keyboard focus, which gets no animation of any kind.
    keys: false,
    // Reduced motion: opacity is the only thing allowed to ease.
    fade: false,
    frame: 0,
    time: 0,
    linger: 0,
    // Trail: where the card is heading and where it is, in window pixels.
    to: { x: 0, y: 0 },
    previous: { x: 0, y: 0 },
    x: 0,
    y: 0,
    pace: 0,
    // Swing: -1 while the card hangs above the cursor, 1 while below, and
    // the point it hangs from in its own coordinates.
    hang: -1,
    origin: { x: 0, y: 0 },
    angle: 0,
    spin: 0,
    // Pop: 0 tucked into the cursor point, 1 out at rest. One spring drives
    // the arc, the size and the opacity, so turning back mid-way keeps its
    // speed and nothing falls out of step.
    out: 0,
    outSpeed: 0,
    // Which way the arc bows and how far it lifts, fixed while on screen.
    side: 1,
    lift: 0,
  };
}

function useMedia(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const pictured = (target: EventTarget) =>
  (target as Element).closest<HTMLElement>("[data-picture]");

/** The box being pointed at. A link in prose can wrap, so take the line the
    pointer is on instead of the block around every line. */
function boxAt(element: HTMLElement, x: number, y: number) {
  for (const line of element.getClientRects()) {
    if (x >= line.left && x <= line.right && y >= line.top && y <= line.bottom) {
      return line;
    }
  }
  return element.getBoundingClientRect();
}

export function PictureHover({
  as: Tag = "div",
  className,
  children,
}: {
  as?: "div" | "ul";
  className?: string;
  children: ReactNode;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const arc = useRef<HTMLDivElement>(null);
  const swing = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const motion = useRef(createMotion());
  const videos = useRef(new Map<string, HTMLVideoElement>());

  const [pictures, setPictures] = useState<string[]>([]);
  const [active, setActive] = useState("");
  const [shown, setShown] = useState(false);
  // Pictures cross-fade while the card is on screen, but the first one must
  // already be in place when the card pops in.
  const [swapping, setSwapping] = useState(false);

  const canHover = useMedia("(hover: hover) and (pointer: fine)");
  const tilt = TILTS[Math.max(0, pictures.indexOf(active)) % TILTS.length];

  // Every picture inside is fetched up front, so none arrives late.
  const collect = useCallback((root: HTMLElement | null) => {
    if (!root) return;
    const found = Array.from(
      root.querySelectorAll<HTMLElement>("[data-picture]"),
      (element) => element.dataset.picture ?? "",
    );
    setPictures([...new Set(found)].filter(Boolean));
  }, []);

  function paint() {
    const m = motion.current;
    if (!anchor.current || !arc.current || !swing.current || !stack.current) {
      return;
    }
    // Tucked, the card's centre sits on the point it hangs from.
    const t = m.pinned ? 1 : m.out;
    const bow = Math.sin(t * Math.PI);
    const x = (m.origin.x - WIDTH / 2) * (1 - t) - bow * BOW_SIDE * m.side;
    const y = (m.origin.y - HEIGHT / 2) * (1 - t) - bow * m.lift;
    const turn = -START_TURN * m.side * (1 - t);

    anchor.current.dataset.side = m.hang < 0 ? "above" : "below";
    anchor.current.style.transform = `translate3d(${m.x}px, ${m.y}px, 0)`;
    arc.current.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${turn}deg)`;
    swing.current.style.transformOrigin = `${m.origin.x}px ${m.origin.y}px`;
    swing.current.style.transform = `rotate(${m.angle}deg)`;
    stack.current.toggleAttribute("data-fade", m.fade);
    stack.current.style.transform = `scale(${START_SCALE + (1 - START_SCALE) * t})`;
    stack.current.style.opacity = `${clamp(m.out, 0, 1)}`;
  }

  function tick(now: number) {
    const m = motion.current;
    const dt = Math.min(1 / 30, (now - m.time) / 1000);
    const goal = m.shown ? 1 : 0;
    m.time = now;

    if (dt > 0) {
      // Trail the pointer, more loosely the faster it travels.
      const travelled = Math.hypot(m.to.x - m.previous.x, m.to.y - m.previous.y);
      m.previous = { ...m.to };
      m.pace += (travelled / dt - m.pace) * (1 - Math.exp(-12 * dt));
      const rate =
        FOLLOW_TIGHT -
        (FOLLOW_TIGHT - FOLLOW_LOOSE) * Math.min(1, m.pace / FAST_POINTER);
      const pull = 1 - Math.exp(-rate * dt);
      const stepX = (m.to.x - m.x) * pull;
      m.x += stepX;
      m.y += (m.to.y - m.y) * pull;

      // Swing: sideways travel tips the card, the spring rights it.
      const lean = clamp(
        m.hang * (stepX / dt) * LEAN_PER_SPEED,
        -MAX_LEAN,
        MAX_LEAN,
      );
      const pop = m.shown ? POP : TUCK;

      // Springs advance in slices of 4ms at most, so they bounce the same
      // on a 60Hz screen as on a 120Hz one.
      const slices = Math.ceil(dt / SPRING_SLICE);
      const slice = dt / slices;
      for (let i = 0; i < slices; i++) {
        m.spin +=
          (SWING_STIFFNESS * (lean - m.angle) - SWING_DAMPING * m.spin) * slice;
        m.angle += m.spin * slice;
        m.outSpeed +=
          (pop.stiffness * (goal - m.out) - pop.damping * m.outSpeed) * slice;
        m.out += m.outSpeed * slice;
      }
    }

    // Once the card has faded out there is nothing left worth animating.
    const gone = !m.shown && m.out <= 0.01;
    const still =
      gone ||
      (Math.abs(m.to.x - m.x) + Math.abs(m.to.y - m.y) < 0.1 &&
        Math.abs(m.angle) + Math.abs(m.spin) < 0.01 &&
        Math.abs(goal - m.out) + Math.abs(m.outSpeed) < 0.001);
    if (still) {
      Object.assign(m, {
        x: m.to.x,
        y: m.to.y,
        pace: 0,
        angle: 0,
        spin: 0,
        out: goal,
        outSpeed: 0,
        gone: !m.shown,
      });
      if (!m.shown) setSwapping(false);
    }
    paint();
    m.frame = still ? 0 : requestAnimationFrame(tick);
  }

  function run() {
    const m = motion.current;
    if (m.frame) return;
    m.time = performance.now();
    m.frame = requestAnimationFrame(tick);
  }

  function show(
    element: HTMLElement,
    pointerX: number,
    pointerY: number,
    keys = false,
  ) {
    const m = motion.current;
    const src = element.dataset.picture;
    if (!src || !anchor.current) return;
    window.clearTimeout(m.linger);
    m.linger = 0;

    const calm = prefersStill();
    const pinned = keys || calm;
    const box = boxAt(element, pointerX, pointerY);
    // A pinned card sits over the middle of the link, wherever the pointer is.
    const fromX = pinned ? box.left + box.width / 2 : pointerX;
    const fromY = pinned ? box.top + box.height / 2 : pointerY;
    // Above the link when there is room, below it otherwise.
    const above = box.top >= HEIGHT + GAP + EDGE;
    const x = clamp(fromX - WIDTH / 2, EDGE, window.innerWidth - WIDTH - EDGE);
    const y = clamp(
      above
        ? fromY - box.height / 2 - GAP - HEIGHT
        : fromY + box.height / 2 + GAP,
      EDGE,
      window.innerHeight - HEIGHT - EDGE,
    );

    m.to = { x, y };
    m.hang = above ? -1 : 1;
    m.origin = { x: fromX - x, y: fromY - y };

    // Nothing on screen, or nothing allowed to move: start in place instead
    // of travelling over from wherever the card last was.
    if (m.gone || pinned) {
      Object.assign(m, {
        x,
        y,
        previous: { x, y },
        pace: 0,
        angle: 0,
        spin: 0,
      });
    }
    if (m.gone) {
      m.side = fromX < box.left + box.width / 2 ? 1 : -1;
      // Only lift as far as there is room above the card.
      m.lift = clamp(y - EDGE / 2, 0, BOW_LIFT);
    }

    // The keyboard swaps pictures at once; the mouse cross-fades them.
    if (m.shown && m.keys !== keys) setSwapping(!keys);
    Object.assign(m, { gone: false, pinned, keys, fade: calm && !keys });

    setActive(src);
    if (!m.shown) {
      m.shown = true;
      setShown(true);
    }

    if (pinned) {
      cancelAnimationFrame(m.frame);
      Object.assign(m, { frame: 0, out: 1, outSpeed: 0 });
      paint();
    } else {
      run();
    }
  }

  /** Put the card away. `instant` is for the keyboard, which never animates. */
  function hide(instant = false) {
    const m = motion.current;
    window.clearTimeout(m.linger);
    m.linger = 0;
    if (!m.shown) return;
    m.shown = false;
    setShown(false);

    if (instant || m.pinned) {
      cancelAnimationFrame(m.frame);
      Object.assign(m, {
        frame: 0,
        out: 0,
        outSpeed: 0,
        angle: 0,
        spin: 0,
        pace: 0,
        gone: true,
        fade: m.fade && !instant,
      });
      setSwapping(false);
      paint();
    } else {
      run();
    }
  }

  function leave() {
    const m = motion.current;
    if (m.shown && !m.linger) {
      m.linger = window.setTimeout(() => hide(), LINGER_MS);
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const element = pictured(event.target);
    if (element) show(element, event.clientX, event.clientY);
    else leave();
  }

  function onFocus(event: FocusEvent) {
    const element = pictured(event.target);
    if (!element || !event.target.matches(":focus-visible")) return;
    const line = element.getClientRects()[0] ?? element.getBoundingClientRect();
    show(element, line.left + line.width / 2, line.top + line.height / 2, true);
  }

  useEffect(() => {
    if (!shown) return;
    const frame = requestAnimationFrame(() =>
      setSwapping(!motion.current.keys),
    );

    // The card is pinned to the cursor, so anything that moves the page
    // under it puts it away.
    const dismiss = () => hide();
    // Except a card shown by the keyboard: tabbing to a link off screen
    // scrolls to it, so the card follows its link instead of vanishing as it
    // arrives.
    let refocus = 0;
    const onScroll = () => {
      const focused = document.activeElement;
      const element =
        motion.current.keys && focused ? pictured(focused) : null;
      if (!element) {
        dismiss();
        return;
      }
      cancelAnimationFrame(refocus);
      refocus = requestAnimationFrame(() => {
        const line =
          element.getClientRects()[0] ?? element.getBoundingClientRect();
        show(element, line.left + line.width / 2, line.top + line.height / 2, true);
      });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide(true);
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(refocus);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("keydown", onKey);
    };
    // `hide` only reads refs, so the first one made is as good as any.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // A video plays only while it is the one on show, and from the start each
  // time. Reduced motion gets its first frame and no playback.
  useEffect(() => {
    for (const [src, video] of videos.current) {
      if (shown && src === active && !prefersStill()) {
        video.currentTime = 0;
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    }
  }, [shown, active]);

  useEffect(() => {
    const m = motion.current;
    return () => {
      cancelAnimationFrame(m.frame);
      window.clearTimeout(m.linger);
    };
  }, []);

  return (
    <>
      <Tag
        ref={collect}
        className={className}
        onPointerMove={onPointerMove}
        onPointerLeave={() => hide()}
        onPointerCancel={() => hide()}
        onFocus={onFocus}
        onBlur={leave}
      >
        {children}
      </Tag>
      {canHover &&
        pictures.length > 0 &&
        createPortal(
          <div
            ref={anchor}
            className="picture-card"
            style={{ width: WIDTH, height: HEIGHT }}
            aria-hidden="true"
          >
            <div ref={arc} className="picture-card-arc">
              <div ref={swing} className="picture-card-swing">
                <div
                  ref={stack}
                  className="picture-card-stack"
                  style={{ width: WIDTH, height: HEIGHT, rotate: `${tilt}deg` }}
                  data-swapping={swapping || undefined}
                >
                  {pictures.map((src) =>
                    src.endsWith(".mp4") ? (
                      <video
                        key={src}
                        ref={(element) => {
                          if (element) videos.current.set(src, element);
                          else videos.current.delete(src);
                        }}
                        className="picture-card-picture"
                        data-active={src === active || undefined}
                        style={{ maxWidth: WIDTH, maxHeight: HEIGHT }}
                        src={src}
                        muted
                        loop
                        playsInline
                        preload="auto"
                        disablePictureInPicture
                        onLoadedData={(event) => {
                          event.currentTarget.dataset.loaded = "";
                        }}
                      />
                    ) : (
                      // A plain img: these are small files already cut to
                      // size, and the card must not wait on an optimiser.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={src}
                        className="picture-card-picture"
                        data-active={src === active || undefined}
                        style={{ maxWidth: WIDTH, maxHeight: HEIGHT }}
                        src={src}
                        alt=""
                        decoding="async"
                        fetchPriority="low"
                        draggable={false}
                        // Marks the picture as arrived, so a late one eases
                        // in instead of cutting in.
                        onLoad={(event) => {
                          event.currentTarget.dataset.loaded = "";
                        }}
                      />
                    ),
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
