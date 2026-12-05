#!/usr/bin/env node
// Exports every Firestore document (with subcollections) and every Firebase
// Auth user's uid/email to one JSON file that build-sql.mjs reads.
//
//   npm install --no-save firebase-admin
//   node scripts/firestore-import/export-firestore.mjs --credentials service-account.json --out pbhs-export.json
//
// The service account key comes from Firebase console > Project settings >
// Service accounts > Generate new private key. Read-only: nothing in Firebase
// is changed. The output holds cadet data: keep it off GitHub, delete it after.
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const credPath = arg('--credentials', process.env.GOOGLE_APPLICATION_CREDENTIALS);
const outPath = arg('--out', 'pbhs-export.json');
if (!credPath) {
  console.error('Usage: node scripts/firestore-import/export-firestore.mjs --credentials <service-account.json> [--out file]');
  process.exit(1);
}

let admin;
try {
  admin = {
    app: await import('firebase-admin/app'),
    firestore: await import('firebase-admin/firestore'),
    auth: await import('firebase-admin/auth'),
  };
} catch {
  console.error('firebase-admin is not installed. Run: npm install --no-save firebase-admin');
  process.exit(1);
}

const { Timestamp, DocumentReference, GeoPoint } = admin.firestore;
const serviceAccount = JSON.parse(readFileSync(credPath, 'utf8'));
admin.app.initializeApp({ credential: admin.app.cert(serviceAccount) });
const db = admin.firestore.getFirestore();

function plain(v) {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (v instanceof DocumentReference) return v.id;
  if (v instanceof GeoPoint) return { latitude: v.latitude, longitude: v.longitude };
  if (v instanceof Date) return v.toISOString();
  if (v instanceof Uint8Array) return Buffer.from(v).toString('base64');
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = plain(x);
    return out;
  }
  return v;
}

const documents = [];

async function exportCollection(coll) {
  const refs = await coll.listDocuments(); // includes "missing" parents of subcollections
  for (let i = 0; i < refs.length; i += 300) {
    const snaps = await db.getAll(...refs.slice(i, i + 300));
    for (const s of snaps) if (s.exists) documents.push({ path: s.ref.path, data: plain(s.data()) });
  }
  process.stdout.write(`  ${coll.path}: ${refs.length}\n`);
  // Subcollections, a few documents at a time.
  for (let i = 0; i < refs.length; i += 20) {
    const subs = await Promise.all(refs.slice(i, i + 20).map((r) => r.listCollections()));
    for (const list of subs) for (const sub of list) await exportCollection(sub);
  }
}

console.log('Exporting Firestore...');
for (const coll of await db.listCollections()) await exportCollection(coll);

console.log('Exporting Firebase Auth users (uid, email, name only)...');
const authUsers = [];
let pageToken;
do {
  const page = await admin.auth.getAuth().listUsers(1000, pageToken);
  for (const u of page.users) authUsers.push({ uid: u.uid, email: u.email || null, displayName: u.displayName || null });
  pageToken = page.pageToken;
} while (pageToken);

writeFileSync(outPath, JSON.stringify({
  format: 'cadetcadre-firestore-export',
  version: 1,
  exportedAt: new Date().toISOString(),
  project: serviceAccount.project_id || null,
  documents,
  authUsers,
}));
console.log(`Wrote ${documents.length} documents and ${authUsers.length} accounts to ${outPath}`);
process.exit(0);
