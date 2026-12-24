#!/usr/bin/env node
// Prepares a film, or a still of a screen, that belongs to this site rather than to cashu-design-website,
// and lists it in src/data/work-own.json. Run sync-work.mjs afterwards.
//
//   node scripts/add-piece.mjs <file> --id felt-site --title "feltwallet.com" \
//     --project felt --year 2026 --at 6 --alt "What the film shows."
//
// A .png is a screen. For a film, --at is the second its still is taken from, and where it starts playing on the
// wall. Encodes match that repo's media step. Needs ffmpeg, and that repo beside
// this one for sharp. The list's order is prominence: the first pieces open
// the wall. Adding an id again replaces it in place.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sharp = createRequire(join(root, "../cashu-design-website/package.json"))("sharp");
const out = join(root, "public/work");
const list = join(root, "src/data/work-own.json");

const option = { type: "string" };
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { id: option, title: option, project: option, year: option, at: option, alt: option },
});
const [file] = positionals;
const { id, title, project, year, at, alt } = values;
if (!file || !id || !title || !project || !year || !alt) throw new Error("see the usage at the top of this file");

const isScreen = file.endsWith(".png");
if (!isScreen && !at) throw new Error("a film needs --at");

const run = (command, args, options) => execFileSync(command, args, options);
const probe = JSON.parse(
  run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate:format=duration", "-of", "json", file]),
);
const { width, height, r_frame_rate } = probe.streams[0];
const [n, d] = r_frame_rate.split("/").map(Number);
const duration = Number(probe.format.duration);

const fit = (edge) => {
  const k = Math.min(1, edge / Math.max(width, height));
  return [Math.round((width * k) / 2) * 2, Math.round((height * k) / 2) * 2];
};
const encode = (name, edge, fps, crf, rate, gop) => {
  const [w, h] = fit(edge);
  run("ffmpeg", [
    "-v", "error", "-y", "-i", file, "-an",
    "-vf", `scale=${w}:${h}:flags=lanczos,fps=${fps}`,
    "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-crf", crf, "-maxrate", `${rate}M`, "-bufsize", `${rate * 2}M`,
    "-g", gop, "-movflags", "+faststart", join(out, name),
  ].map(String));
  return [w, h];
};

mkdirSync(out, { recursive: true });
const fps = Math.min(60, Math.round(n / d));
let [w, h] = [width, height];
if (!isScreen) {
  [w, h] = encode(`${id}.mp4`, 1920, fps, 23, 6, fps * 2);
  // Kept at the film's own rate: with only 24 fps clips playing, Chrome slows
  // the whole page to 30 frames a second, and the wall's drift with it.
  encode(`${id}-preview.mp4`, 560, fps, 31, 0.65, fps);
}

const still = isScreen ? readFileSync(file) : run("ffmpeg", ["-v", "error", "-ss", at, "-i", file, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], {
  maxBuffer: 1 << 27,
});
const raster = async (edge) => {
  const image = sharp(still).resize(edge, edge, { fit: "inside", withoutEnlargement: true });
  const name = `${id}-${Math.min(edge, Math.max(width, height))}`;
  const { width: iw, height: ih } = await image.clone().avif({ quality: 54, effort: 5 }).toFile(join(out, `${name}.avif`));
  await image.clone().webp({ quality: 80, effort: 5, smartSubsample: true }).toFile(join(out, `${name}.webp`));
  return { avif: `/work/${name}.avif`, webp: `/work/${name}.webp`, w: iw, h: ih };
};
const { dominant } = await sharp(still).stats();
const hex = (v) => v.toString(16).padStart(2, "0");

const piece = {
  id, title, project, year: Number(year), type: isScreen ? "screen" : "video", alt, w, h, alpha: false,
  color: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`,
  tile: await raster(768),
  full: await raster(2048),
  ...(!isScreen && {
    video: { preview: `/work/${id}-preview.mp4`, full: `/work/${id}.mp4`, duration: Math.round(duration * 100) / 100, posterTime: Number(at) },
  }),
};

let pieces = [];
try {
  pieces = JSON.parse(readFileSync(list, "utf8"));
} catch {
  // The first piece starts the list.
}
const place = pieces.findIndex((p) => p.id === id);
if (place < 0) pieces.push(piece);
else pieces[place] = piece;
writeFileSync(list, `${JSON.stringify(pieces, null, 2)}\n`);
console.log(`${id}: ${w} x ${h}`);
