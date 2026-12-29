// Uploads are rebuilt from picture data only (cleanImage.js).
import { describe, it, expect } from 'vitest';
import { cleanImage } from './cleanImage.js';
import { isBlockedName, randomPath, safeContents } from './files.js';

const bin = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const text = (b) => new TextDecoder('latin1').decode(b);
const enc = (s) => new TextEncoder().encode(s);
const join = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));

// Real 1x1 images.
const PNG = bin('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
const WEBP = bin('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==');
const JPEG = bin('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z');
const PHP = enc('<?php system($_GET["c"]); ?>');

const segment = (marker, body) => join([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff], body);
// EXIF with "taken with the phone on its side" (6) and a GPS note.
const EXIF = segment(0xe1, join(enc('Exif\0\0MM'), [0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0], enc('GPS 26.2379,-80.1248')));
const pngChunk = (name, body) => join([0, 0, 0, body.length], enc(name), body, [0, 0, 0, 0]);

describe('cleanImage', () => {
  it('keeps clean images as they are', () => {
    expect(cleanImage(PNG, 'image/png')).toEqual(PNG);
    expect(cleanImage(JPEG, 'image/jpeg')).toEqual(JPEG);
    expect(cleanImage(WEBP, 'image/webp')).toEqual(WEBP);
  });

  it('drops code hidden after the picture', () => {
    for (const [img, type] of [[PNG, 'image/png'], [JPEG, 'image/jpeg'], [WEBP, 'image/webp']]) {
      expect(cleanImage(join(img, PHP), type)).toEqual(img);
    }
  });

  it('drops GPS and comments from a JPEG but keeps it the right way up', () => {
    const photo = join(JPEG.slice(0, 20), EXIF, segment(0xfe, PHP), JPEG.slice(20));
    const out = cleanImage(photo, 'image/jpeg');
    expect(text(photo)).toContain('GPS 26.2379');
    expect(text(out)).not.toContain('GPS');
    expect(text(out)).not.toContain('<?php');
    const at = text(out).indexOf('Exif');
    expect([...out.slice(at + 14, at + 16)]).toEqual([0, 1]); // one tag:
    expect([...out.slice(at + 16, at + 18), out[at + 25]]).toEqual([1, 0x12, 6]); // orientation 6
    // Cleaning again changes nothing.
    expect(cleanImage(out, 'image/jpeg')).toEqual(out);
  });

  it('drops text chunks from a PNG and metadata from a WebP', () => {
    const png = join(PNG.slice(0, 33), pngChunk('tEXt', PHP), PNG.slice(33));
    expect(cleanImage(png, 'image/png')).toEqual(PNG);
    const exif = join(enc('EXIF'), [PHP.length, 0, 0, 0], PHP);
    const webp = join(WEBP, exif);
    new DataView(webp.buffer).setUint32(4, webp.length - 8, true);
    expect(cleanImage(webp, 'image/webp')).toEqual(WEBP);
  });

  it('refuses files that only start like an image', () => {
    expect(cleanImage(join(PNG.slice(0, 8), PHP), 'image/png')).toBe(null);
    expect(cleanImage(join([0xff, 0xd8, 0xff], PHP), 'image/jpeg')).toBe(null);
    expect(cleanImage(join(enc('RIFF\x1c\0\0\0WEBP'), PHP), 'image/webp')).toBe(null);
    expect(cleanImage(JPEG.slice(0, 60), 'image/jpeg')).toBe(null);
  });

  it('refuses a tiny file that claims a huge picture', () => {
    const bomb = PNG.slice();
    new DataView(bomb.buffer).setUint32(16, 100000);
    new DataView(bomb.buffer).setUint32(20, 100000);
    expect(cleanImage(bomb, 'image/png')).toBe(null);
  });
});

describe('file names', () => {
  it('blocks programs and web pages, also when disguised', () => {
    for (const n of ['a.php', 'a.PHP', 'a.jsp', 'a.php.jpg', 'a.php5', 'a.php ', 'a.php.', 'a.phtml', 'a.exe', 'a.html', 'a.svg', '.htaccess']) {
      expect(isBlockedName(n), n).toBe(true);
    }
    for (const n of ['photo.jpg', 'My form v1.2.pdf', 'phpnotes.pdf', 'J. Smith.png', 'deck.pptx']) {
      expect(isBlockedName(n), n).toBe(false);
    }
  });
  it('keeps the folders and replaces the name', () => {
    expect(randomPath('documents/news/1_a.pdf', 'application/pdf')).toMatch(/^documents\/news\/[0-9a-f-]{36}\.pdf$/);
  });
});

describe('slides', () => {
  const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  // A zip's table of contents with these file names (no file data needed).
  const zip = (...names) => {
    const entries = names.map((n) => { const e = new Uint8Array(46 + n.length); e.set([0x50, 0x4b, 1, 2]); e[28] = n.length; e.set(enc(n), 46); return e; });
    const start = join([0x50, 0x4b, 3, 4], new Uint8Array(26));
    const end = new Uint8Array(22);
    end.set([0x50, 0x4b, 5, 6]); end[10] = names.length; end[16] = start.length;
    return join(start, ...entries, end);
  };
  const check = (...names) => safeContents(zip(...names).buffer, PPTX);
  it('accepts a presentation, not another zip or one with macros', () => {
    expect(check('[Content_Types].xml', 'ppt/presentation.xml')).not.toBe(null);
    expect(check('evil.php')).toBe(null);
    expect(check('ppt/presentation.xml', 'ppt/vbaProject.bin')).toBe(null);
    expect(safeContents(join([0x50, 0x4b, 3, 4], PHP).buffer, PPTX)).toBe(null);
  });
});
