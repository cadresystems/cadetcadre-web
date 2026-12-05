import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { normalizeValue, normalizeExport, buildStageSql, buildRunSql, dollarQuote, summarize } from './lib.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/sample-export.json', import.meta.url), 'utf8'));

describe('normalizeValue', () => {
  it('turns every Timestamp shape into an ISO string', () => {
    const iso = '2024-08-01T12:00:00.000Z';
    expect(normalizeValue({ _seconds: 1722513600, _nanoseconds: 0 })).toBe(iso);
    expect(normalizeValue({ seconds: 1722513600, nanoseconds: 0 })).toBe(iso);
    expect(normalizeValue({ __datatype__: 'timestamp', value: { _seconds: 1722513600, _nanoseconds: 0 } })).toBe(iso);
    expect(normalizeValue({ __time__: iso })).toBe(iso);
  });

  it('keeps ordinary maps and walks arrays and nested objects', () => {
    expect(normalizeValue({ a: 1, b: [{ seconds: 0, nanoseconds: 0 }], c: { seconds: 5, label: 'x' } }))
      .toEqual({ a: 1, b: ['1970-01-01T00:00:00.000Z'], c: { seconds: 5, label: 'x' } });
  });

  it('turns references into document ids', () => {
    expect(normalizeValue({ __datatype__: 'documentReference', value: 'roster/abc' })).toBe('abc');
  });
});

describe('normalizeExport', () => {
  it('reads node-firestore-import-export files, subcollections included', () => {
    const { docs, authUsers } = normalizeExport(fixture);
    expect(docs.map((d) => d.path).sort()).toEqual([
      'attendance/Attendance0000000001',
      'documents/Doc00000000000000001',
      'roster/RosterDoe00000000001',
      'specialTeams/drill',
      'specialTeams/drill/results/Result00000000000001',
      'users/UIDCADET00000000000000000001',
    ]);
    expect(authUsers).toEqual([]);
    const roster = docs.find((d) => d.path.startsWith('roster/'));
    expect(roster.data.createdAt).toBe('2024-08-01T12:00:00.000Z');
    expect(roster.data).not.toHaveProperty('__collections__');
    expect(docs.find((d) => d.path.startsWith('documents/')).data.owner).toBe('UIDCADET00000000000000000001');
  });

  it('reads the exporter format with Firebase Auth users', () => {
    const out = normalizeExport({
      format: 'cadetcadre-firestore-export',
      documents: [{ path: 'roster/x', data: { fullName: 'A' } }],
      authUsers: [{ uid: 'u1', email: 'a@b.c' }, { email: 'no-uid@b.c' }],
    });
    expect(out.docs).toEqual([{ path: 'roster/x', data: { fullName: 'A' } }]);
    expect(out.authUsers).toEqual([{ uid: 'u1', email: 'a@b.c', displayName: null }]);
  });

  it('reads a plain {collection: {id: fields}} object', () => {
    expect(normalizeExport({ events: { e1: { title: 'T' } } }).docs).toEqual([{ path: 'events/e1', data: { title: 'T' } }]);
  });

  it('rejects empty or broken exports', () => {
    expect(() => normalizeExport([])).toThrow();
    expect(() => normalizeExport({})).toThrow(/No documents/);
    expect(() => normalizeExport({ documents: [{ path: 'roster', data: {} }] })).toThrow(/Not a document path/);
  });
});

describe('SQL', () => {
  it('picks a dollar-quote tag that is not in the text', () => {
    expect(dollarQuote('abc')).toBe('$cc$abc$cc$');
    expect(dollarQuote('a $cc$ b')).toBe('$cc1$a $cc$ b$cc1$');
  });

  it('splits staging into files under the size limit', () => {
    const docs = Array.from({ length: 50 }, (_, i) => ({ path: `roster/r${i}`, data: { fullName: 'X'.repeat(100) } }));
    const files = buildStageSql({ docs, authUsers: [{ uid: 'u', email: 'e' }] }, { school: 'pbhs', chunkBytes: 1000 });
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) expect(f).toContain("where slug = 'pbhs'");
    expect(files.at(-1)).toContain('importer.stage_auth_users');
    const staged = files.slice(0, -1).flatMap((f) => JSON.parse(f.match(/\$cc\$(.*)\$cc\$/s)[1]));
    expect(staged).toEqual(docs);
  });

  it('refuses unsafe school slugs, modes and time zones', () => {
    const exp = normalizeExport(fixture);
    expect(() => buildStageSql(exp, { school: "x'; drop table roster; --" })).toThrow(/slug/);
    expect(() => buildRunSql({ school: 'pbhs', mode: 'wipe' })).toThrow(/mode/);
    expect(() => buildRunSql({ school: 'pbhs', tz: "x'" })).toThrow(/time zone/);
    expect(buildRunSql({ school: 'pbhs' })).toContain("importer.run((select id from public.schools where slug = 'pbhs'), 'refresh', 'America/New_York')");
  });

  it('summarizes collections', () => {
    expect(summarize(normalizeExport(fixture)).collections).toEqual({
      attendance: 1, documents: 1, roster: 1, specialTeams: 1, 'specialTeams/results': 1, users: 1,
    });
  });
});
