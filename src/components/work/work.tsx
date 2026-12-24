"use client";

import pieces from "@/data/work.json";
import { useEffect, useRef, useState } from "react";
import "./work.css";

type Piece = { id: string; title: string; project: string; year: number; type: string };
/** The running wall. It is plain DOM, outside React. */
type Wall = { focus: (id: string, instant?: boolean) => unknown; blur: () => void; destroy: () => void };

const ALL = pieces as unknown as Piece[];
const KIND: Record<string, string> = { image: "Image", screen: "Screen", icon: "Mark", video: "Film", model: "3D" };
const PROJECTS = [...new Set(ALL.map((piece) => piece.project))];

const HINT_DELAY_MS = 900;

const hashId = () => decodeURIComponent(location.hash.slice(1));

function setHash(id: string | null) {
  history.replaceState(null, "", id ? `#${id}` : location.pathname + location.search);
}

/** Closes the list: with its fade for a pointer, at once for the keyboard. */
function closeList(dialog: HTMLDialogElement | null, event: React.MouseEvent) {
  dialog?.toggleAttribute("data-instant", event.detail === 0);
  dialog?.close();
}

/**
 * The work: one endless wall of pieces that drifts slowly by itself. Pieces
 * and their media come from scripts/sync-work.mjs and scripts/add-piece.mjs.
 */
export function Work() {
  const root = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDialogElement>(null);
  const wall = useRef<Wall | null>(null);

  const [hovered, setHovered] = useState<Piece | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    let hintTimer: ReturnType<typeof setTimeout> | undefined;
    const dropHint = () => {
      clearTimeout(hintTimer);
      setHint(null);
    };
    const ui = {
      hover: (piece: Piece | null) => setHovered(piece),
      focus: (piece: Piece) => {
        dropHint();
        setHovered(null);
        setHash(piece.id);
      },
      blur: () => setHash(null),
      touched: dropHint,
    };

    // A link straight to a piece, on arrival or followed later: /work#felt-site
    const follow = () => {
      const id = hashId();
      if (id) wall.current?.focus(id, true);
      else wall.current?.blur();
    };
    addEventListener("hashchange", follow);

    import("./grid.js")
      .then(({ createGrid }) => {
        if (!live) return;
        const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
        wall.current = createGrid({ root: root.current, viewer: viewer.current, assets: pieces, ui, reducedMotion });
        const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
        hintTimer = setTimeout(
          () => setHint(touch ? "Drag to look around." : "Drag or scroll to look around."),
          HINT_DELAY_MS,
        );
        if (hashId()) follow();
      })
      .catch((error) => {
        console.error(error);
        if (live) setFailed(true);
      });

    return () => {
      live = false;
      clearTimeout(hintTimer);
      removeEventListener("hashchange", follow);
      wall.current?.destroy();
      wall.current = null;
    };
  }, []);

  return (
    <>
      <div className="work-stage">
        <div ref={root} className="grid" />
        {failed && <p className="work-note">The work could not be loaded. Reload to try again.</p>}
        <noscript>
          <p className="work-note">This page needs JavaScript to show the work.</p>
        </noscript>
      </div>

      <div className="work-foot">
        <div className="min-w-0" aria-live="polite">
          {hovered ? (
            <p className="caption">
              <span className="caption-title">{hovered.title}</span>
              {hovered.project !== hovered.title && <span>{hovered.project}</span>}
              <span className="caption-year">{hovered.year}</span>
            </p>
          ) : (
            hint && <p className="hint">{hint}</p>
          )}
        </div>
        <div className="work-tools">
          <button
            type="button"
            className="work-button"
            aria-haspopup="dialog"
            onClick={(e) => {
              list.current?.toggleAttribute("data-instant", e.detail === 0);
              list.current?.showModal();
            }}
          >
            list
          </button>
        </div>
      </div>

      <dialog
        ref={list}
        className="work-list"
        aria-labelledby="work-list-title"
        onCancel={(e) => e.currentTarget.setAttribute("data-instant", "")}
        onClick={(e) => e.target === e.currentTarget && closeList(e.currentTarget, e)}
      >
        <div className="work-list-head">
          <h2 id="work-list-title" tabIndex={-1} autoFocus className="font-medium">
            All work
          </h2>
          <button type="button" className="work-button" onClick={(e) => closeList(list.current, e)}>
            close
          </button>
        </div>
        {PROJECTS.map((project) => (
          <section key={project}>
            <h3>{project}</h3>
            <ul>
              {ALL.filter((piece) => piece.project === project).map((piece) => (
                <li key={piece.id}>
                  <button
                    type="button"
                    className="work-row"
                    onClick={(e) => {
                      closeList(list.current, e);
                      wall.current?.focus(piece.id, e.detail === 0);
                    }}
                  >
                    <span>{piece.title}</span>
                    <span>{KIND[piece.type]}</span>
                    <span>{piece.year}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </dialog>

      {/* Filled in by grid.js when a piece is opened. */}
      <dialog ref={viewer} className="viewer" aria-label="Piece">
        <div className="viewer-media" tabIndex={-1} autoFocus />
        <div className="work-foot">
          <p className="caption">
            <span className="caption-title" />
            <span className="caption-project" />
            <span className="caption-year" />
          </p>
          <button type="button" className="work-button" data-close>
            close
          </button>
        </div>
      </dialog>
    </>
  );
}
