// TIDEWARDENS — hand-in program for the turn-based tactics bounty.
// Copies the static game/ and screenshots/ beside this file into the output
// directory and writes dossier.json with the vendored make.fun library, so the
// judge reads exactly the files a browser would load. Deterministic: no clock,
// no randomness, sorted nothing-by-hand — the same repo always writes the same
// bytes, run after run. Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so a local run refuses exactly what grading would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly and early, before writing anything, if the hand-in is malformed:
// a missing page or the wrong screenshot count is a local fix, not a rejection.
const gameIndex = join(here, 'game', 'index.html');
if (!existsSync(gameIndex)) {
  console.error('main.ts: game/index.html is missing — nothing handed in.');
  process.exit(1);
}
const { readdirSync } = await import('node:fs');
const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((n) => /\.(png|jpe?g)$/i.test(n)).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  console.error(`main.ts: screenshots/ holds ${shotCount} images; the gate wants 3 or 4.`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
// Only chmod a directory we own: in the grader /output is a root-owned mount and
// chmodding it as the unprivileged runner throws EPERM and fails the whole run.
if (typeof process.getuid === 'function' && statSync(out).uid === process.getuid()) {
  chmodSync(out, 0o755);
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = existsSync(join(here, 'screenshots'))
    ? 'screenshots copied'
    : 'no screenshots directory';
  console.log(`TIDEWARDENS handed in: game/ + ${shots}, dossier.json ${Buffer.byteLength(dossier)} bytes (caps: index ${INDEX_HTML_MAX_BYTES}, path ${GAME_PATH_MAX_BYTES}, images ${DOSSIER_MAX_IMAGES}x${DOSSIER_MAX_BYTES}).`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier refused — ${err.message}`);
  console.error('Fix the named file, then run again locally before submitting.');
  process.exitCode = 1;
}
