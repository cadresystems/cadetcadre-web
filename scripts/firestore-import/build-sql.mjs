#!/usr/bin/env node
// Builds the SQL files that import a Firestore export into one school.
//
//   node scripts/firestore-import/build-sql.mjs pbhs-export.json --school pbhs
//
// Options:
//   --school <slug>    the CadetCadre school to load into (required)
//   --out <dir>        where to write the files (default: import-sql)
//   --mode <mode>      refresh (default) or insert_missing
//   --tz <zone>        time zone for dates (default: America/New_York)
//   --chunk-kb <n>     max size of each staging file (default: 800)
//
// Writes 01-stage.sql, 02-stage.sql, ... and 99-run.sql (run them in order in
// the Supabase SQL editor), plus all.sql with everything in one transaction
// for psql. The files hold cadet data: don't commit them, delete them after.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeExport, buildStageSql, buildRunSql, summarize } from './lib.mjs';

function parseArgs(argv) {
  const opts = { out: 'import-sql', mode: 'refresh', tz: 'America/New_York', chunkKb: 800 };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--school') opts.school = argv[++i];
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--mode') opts.mode = argv[++i];
    else if (a === '--tz') opts.tz = argv[++i];
    else if (a === '--chunk-kb') opts.chunkKb = Number(argv[++i]);
    else if (a === '-h' || a === '--help') opts.help = true;
    else rest.push(a);
  }
  opts.file = rest[0];
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help || !opts.file || !opts.school) {
  console.log('Usage: node scripts/firestore-import/build-sql.mjs <export.json> --school <slug> [--out dir] [--mode refresh|insert_missing] [--tz zone] [--chunk-kb n]');
  process.exit(opts.help ? 0 : 1);
}

try {
  const exp = normalizeExport(JSON.parse(readFileSync(opts.file, 'utf8')));
  const stage = buildStageSql(exp, { school: opts.school, chunkBytes: opts.chunkKb * 1000 });
  const run = buildRunSql({ school: opts.school, mode: opts.mode, tz: opts.tz });

  mkdirSync(opts.out, { recursive: true });
  for (const f of readdirSync(opts.out)) if (/^\d\d-(stage|run)\.sql$|^all\.sql$/.test(f)) rmSync(join(opts.out, f));
  stage.forEach((sql, i) => writeFileSync(join(opts.out, `${String(i + 1).padStart(2, '0')}-stage.sql`), sql));
  writeFileSync(join(opts.out, '99-run.sql'), run);
  writeFileSync(join(opts.out, 'all.sql'),
    `\\set ON_ERROR_STOP 1\nbegin;\n${stage.join('\n')}\n${run}\ncommit;\n`);

  const s = summarize(exp);
  console.log(`${s.documents} documents, ${s.authUsers} Firebase Auth users`);
  for (const [c, n] of Object.entries(s.collections).sort()) console.log(`  ${c.padEnd(28)} ${n}`);
  console.log(`\nWrote ${stage.length} staging file(s), 99-run.sql and all.sql to ${opts.out}/`);
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(1);
}
