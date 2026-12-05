// Turns a Firestore export into SQL that stages every document for
// importer.run() (supabase/migrations/*_firestore_import.sql).
// Pure functions only, so they can be unit tested; the CLI is build-sql.mjs.

export const FORMAT = 'cadetcadre-firestore-export';

// ── Values ──────────────────────────────────────────────────────────────────

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function tsToIso(seconds, nanos = 0) {
  const ms = Number(seconds) * 1000 + Math.floor(Number(nanos || 0) / 1e6);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

// Firestore Timestamps and references come out of export tools in several
// shapes. Each becomes plain JSON: timestamps an ISO string, references the
// document id, geopoints {latitude, longitude}.
export function normalizeValue(v) {
  if (Array.isArray(v)) return v.map(normalizeValue);
  if (!isPlainObject(v)) return v;

  const keys = Object.keys(v).sort().join(',');
  if (keys === '_nanoseconds,_seconds') return tsToIso(v._seconds, v._nanoseconds);
  if (keys === 'nanoseconds,seconds') return tsToIso(v.seconds, v.nanoseconds);
  if (keys === '__time__') return new Date(v.__time__).toISOString();

  if ('__datatype__' in v) {
    const val = v.value;
    switch (v.__datatype__) {
      case 'timestamp':
        if (isPlainObject(val)) return tsToIso(val._seconds ?? val.seconds, val._nanoseconds ?? val.nanoseconds);
        return new Date(val).toISOString();
      case 'documentReference':
        return String(val).split('/').pop();
      case 'geopoint':
        return { latitude: val?._latitude ?? val?.latitude, longitude: val?._longitude ?? val?.longitude };
      default:
        return normalizeValue(val);
    }
  }

  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = normalizeValue(x);
  return out;
}

// ── Export formats ──────────────────────────────────────────────────────────

// Walks a nested {collection: {docId: {...fields, __collections__}}} tree.
function walkNested(collections, prefix, docs) {
  for (const [coll, byId] of Object.entries(collections || {})) {
    if (!isPlainObject(byId)) continue;
    for (const [id, raw] of Object.entries(byId)) {
      if (!isPlainObject(raw)) continue;
      const path = prefix ? `${prefix}/${coll}/${id}` : `${coll}/${id}`;
      const { __collections__: sub, ...fields } = raw;
      docs.push({ path, data: normalizeValue(fields) });
      if (sub) walkNested(sub, path, docs);
    }
  }
}

// Accepts:
//  - this repo's exporter: {format, documents: [{path, data}], authUsers: [...]}
//  - node-firestore-import-export: {__collections__: {...}}
//  - a plain {collection: {docId: fields}} object.
// Returns {docs: [{path, data}], authUsers: [{uid, email, displayName}]}.
export function normalizeExport(json) {
  if (!isPlainObject(json)) throw new Error('The export is not a JSON object.');
  let docs = [];
  let authUsers = [];

  if (json.format === FORMAT || Array.isArray(json.documents)) {
    docs = (json.documents || []).map((d) => ({ path: String(d.path), data: normalizeValue(d.data || {}) }));
    authUsers = json.authUsers || [];
  } else if (isPlainObject(json.__collections__)) {
    walkNested(json.__collections__, '', docs);
  } else {
    walkNested(json, '', docs);
  }

  const bad = docs.filter((d) => !/^[^/]+\/[^/]+(\/[^/]+\/[^/]+)*$/.test(d.path));
  if (bad.length) throw new Error(`Not a document path: ${bad[0].path}`);
  if (!docs.length) throw new Error('No documents found in the export.');

  authUsers = authUsers
    .filter((u) => u && u.uid)
    .map((u) => ({ uid: String(u.uid), email: u.email || null, displayName: u.displayName || null }));
  return { docs, authUsers };
}

// ── SQL ─────────────────────────────────────────────────────────────────────

export function dollarQuote(text) {
  let tag = 'cc';
  let n = 0;
  while (text.includes(`$${tag}$`)) tag = `cc${++n}`;
  return `$${tag}$${text}$${tag}$`;
}

const schoolExpr = (slug) => `(select id from public.schools where slug = '${slug}')`;

export function checkSlug(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug || '')) throw new Error(`Bad school slug: ${slug}`);
  return slug;
}

// Splits documents into statements of at most `chunkBytes` of JSON each, so
// every file fits in the Supabase SQL editor.
export function buildStageSql({ docs, authUsers }, { school, chunkBytes = 800_000 }) {
  checkSlug(school);
  const files = [];
  let batch = [];
  let size = 0;
  const flush = () => {
    if (!batch.length) return;
    const json = JSON.stringify(batch);
    files.push(`select importer.stage(${schoolExpr(school)}, ${dollarQuote(json)}::jsonb);\n`);
    batch = [];
    size = 0;
  };
  for (const d of docs) {
    const len = JSON.stringify(d).length + 1;
    if (size + len > chunkBytes) flush();
    batch.push(d);
    size += len;
  }
  flush();
  if (authUsers.length) {
    files.push(`select importer.stage_auth_users(${schoolExpr(school)}, ${dollarQuote(JSON.stringify(authUsers))}::jsonb);\n`);
  }
  return files.map((sql, i) =>
    `-- Firestore import, staging ${i + 1} of ${files.length} (school ${school}). Run the files in order.\n` +
    `do $$ begin if ${schoolExpr(school)} is null then raise exception 'No school with slug ${school}'; end if; end $$;\n` +
    sql);
}

export function buildRunSql({ school, mode = 'refresh', tz = 'America/New_York' }) {
  checkSlug(school);
  if (!['refresh', 'insert_missing'].includes(mode)) throw new Error(`Bad mode: ${mode}`);
  if (!/^[A-Za-z_]+(\/[A-Za-z_]+)*$/.test(tz)) throw new Error(`Bad time zone: ${tz}`);
  return `-- Firestore import: maps the staged documents onto the school's tables.
-- Safe to run again; see docs/PBHS_IMPORT.md.
select jsonb_pretty(importer.run(${schoolExpr(school)}, '${mode}', '${tz}')) as summary;

-- Problems from this run (empty is good).
select level, collection, path, message
  from importer.log
 where run_id = (select run_id from importer.log where school_id = ${schoolExpr(school)} and run_id is not null order by id desc limit 1)
   and level <> 'info'
 order by id
 limit 500;
`;
}

export function summarize({ docs, authUsers }) {
  const counts = {};
  for (const d of docs) {
    const coll = d.path.split('/').filter((_, i) => i % 2 === 0).join('/');
    counts[coll] = (counts[coll] || 0) + 1;
  }
  return { documents: docs.length, authUsers: authUsers.length, collections: counts };
}
