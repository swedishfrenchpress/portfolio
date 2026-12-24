#!/usr/bin/env node
// Brings the pieces on /work over from the cashu-design-website repo, which
// stays the place where pieces are added and their media is prepared.
//
//   (in cashu-design-website)  npm run media
//   (here)                     node scripts/sync-work.mjs [path to that repo]
//
// Pieces of this site's own (add-piece.mjs) come first, then that repo's pieces.
// Copies only the prepared files the manifest names into public/work/, and
// writes src/data/work.json. Files no longer named are removed.

import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Pieces that stay in that repo but are not shown here, by id. */
const LEFT_OUT = new Set([
  "bank-run",
  "bryce",
  "cloud-letters",
  "device", // the Cashu Pixel has its own film here
  "disco-ball",
  "group-chat-film",
  "hand-off",
  "hush-money",
  "launch-screen",
  "link-preview",
  "linking-rings",
  "listening",
  "mirror-ball-button",
  "nut-november-handout",
  "scan-or-tap-to-pay",
  "send-ecash",
  "send-it-like-cash",
  "the-wordmark-cast",
  "till-tap-to-pay",
  "transfer-between-mints",
  "waveform",
  "wallet-recovery",
]);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(process.argv[2] ?? join(root, "../cashu-design-website"));
const source = join(repo, "public");
const target = join(root, "public/work");

const manifest = JSON.parse(readFileSync(join(source, "manifest.json"), "utf8"));
/** Files to copy from that repo. */
const files = new Set();

/** Every "media/…" path in a piece, collected and made absolute for this site. */
const rebase = (value) => {
  if (typeof value === "string" && value.startsWith("media/")) {
    files.add(value.slice("media/".length));
    return `/work/${value.slice("media/".length)}`;
  }
  if (Array.isArray(value)) return value.map(rebase);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rebase(v)]));
  }
  return value;
};

const ids = new Set(manifest.assets.map((piece) => piece.id));
for (const id of LEFT_OUT) if (!ids.has(id)) console.warn(`LEFT_OUT names "${id}", which is not in the manifest`);

const own = JSON.parse(readFileSync(join(root, "src/data/work-own.json"), "utf8"));
const kept = new Set(JSON.stringify(own).match(/(?<="\/work\/)[^"]+/g));

const pieces = [
  ...own,
  ...manifest.assets
    .filter((piece) => !piece.placeholder && !LEFT_OUT.has(piece.id))
    // Only that site's sphere uses the seats and the 3D model; here a model is its still.
    .map(({ seat: _seat, row: _row, model: _model, ...piece }) => rebase(piece)),
];

mkdirSync(target, { recursive: true });
for (const file of readdirSync(target)) if (!files.has(file) && !kept.has(file)) rmSync(join(target, file));
for (const file of files) {
  copyFileSync(join(source, "media", file), join(target, file));
}
writeFileSync(join(root, "src/data/work.json"), `${JSON.stringify(pieces, null, 2)}\n`);

const all = readdirSync(target);
const bytes = all.reduce((sum, file) => sum + statSync(join(target, file)).size, 0);
console.log(`${pieces.length} pieces, ${all.length} files, ${(bytes / 1e6).toFixed(0)} MB`);
