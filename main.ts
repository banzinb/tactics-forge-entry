// main.ts — the entrypoint make.fun runs in its sandbox (Node 22, standard library only, no
// network). It hands in the browser game beside it: `game/` is plain static files a desktop
// browser loads from disk, `screenshots/` holds the three renders the judge looks at, and
// `dossier.json` is the summary the judge reads, built by the vendored make.fun library.
//
// What it does, in order: make the output directory, copy `game/` and `screenshots/` into it, and
// write `dossier.json` from the copy it just made. Outside the grader, MAKEFUN_OUTPUT_DIR stands in
// for `/output`:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The repository root this file sits in, so the paths below work from any working directory. */
const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));

/** Where the entry is written: the grader's /output, or whatever MAKEFUN_OUTPUT_DIR names here. */
const outputRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's own limits (reference/gate.json), restated so this program refuses an entry the
 * scorer would refuse instead of handing one in: 160 KiB of source text, at most 4 screenshots of
 * 256 KiB each, at most 993 entries and 48 MiB under game/, and no path under game/ over 1,000
 * bytes. The 1,000 entries and 64 MiB of /output itself are the platform's, shared with these.
 */
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one directory of the entry into the output, creating it when the source is optional. */
function copyIntoOutput(name: string, required: boolean): void {
  const from = join(repositoryRoot, name);
  const to = join(outputRoot, name);
  if (!existsSync(from)) {
    if (required) throw new Error(`main.ts: ${name}/ is missing beside main.ts; the entry needs it`);
    mkdirSync(to, { recursive: true });
    return;
  }
  cpSync(from, to, { recursive: true });
}

/** How many files the entry actually handed in, printed once so a run says what it wrote. */
function countFiles(directory: string): number {
  if (!existsSync(directory)) return 0;
  let total = 0;
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (statSync(path).isFile()) total += 1;
    }
  };
  walk(directory);
  return total;
}

mkdirSync(outputRoot, { recursive: true });
copyIntoOutput('game', true);
copyIntoOutput('screenshots', false);

const dossierPath = join(outputRoot, 'dossier.json');
try {
  const dossierText = buildDossier(outputRoot, dossierCaps);
  writeFileSync(dossierPath, dossierText);
  console.log(
    `main.ts: wrote ${dossierPath} (${Buffer.byteLength(dossierText)} bytes of dossier over ${countFiles(join(outputRoot, 'game'))} game files and ${countFiles(join(outputRoot, 'screenshots'))} screenshots)`,
  );
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier stops at the first refusal and the grader keeps a run's output, so say it here,
  // where a local run can still be read, and fail the run.
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${error.message}`);
  process.exitCode = 1;
}
